"use server";

/*
  Admin portal actions. Each one re-checks the staff session (with MFA) and
  runs as that staff member under row-level security, so an admin can only
  change families they are assigned to. Errors come back as ?error= on the
  same page.
*/
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Queryable } from "@/lib/db/withUser";
import { asUser, serviceDb } from "@/lib/db/server";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import type { Session } from "@/lib/auth/service";
import { randomToken } from "@/lib/auth/crypto";
import { sendEmail } from "@/lib/email";
import { appOrigin } from "@/lib/server/env";
import { friendly, lines, list, PERMISSIONS, text, mondayOf } from "@/lib/lesson";

const UUID = /^[0-9a-f-]{36}$/i;
const uuid = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  if (!UUID.test(s)) throw new Error("Something was missing from the form.");
  return s;
};
const withMsg = (path: string, key: "ok" | "error", msg: string) => `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`;

/** Run as the signed-in staff member; redirect back with a message. */
async function run(
  back: string, ok: string, fn: (q: Queryable, s: Session) => Promise<string | void>,
  afterCommit?: () => Promise<void>,
): Promise<never> {
  const s = await requireStaff();
  let dest = back;
  try {
    const r = await asUser(asSessionUser(s), (q) => fn(q, s));
    if (r) dest = r;
    // Side effects such as email happen only once the change is committed.
    if (afterCommit) await afterCommit();
  } catch (e) {
    redirect(withMsg(back, "error", friendly(e)));
  }
  revalidatePath("/admin", "layout");
  redirect(withMsg(dest, "ok", ok));
}

// ---------- Families ----------
export async function createFamilyAction(fd: FormData) {
  await run("/admin/families", "Family created. Add a child, then invite the account holder.", async (q) => {
    const name = text(fd.get("name"), 80);
    const { rows } = await q.query<{ id: string }>("select admin_create_family($1, $2) id", [name, String(fd.get("plan") ?? "")]);
    return `/admin/families/${rows[0].id}`;
  });
}

export async function assignSelfAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await run(`/admin/families`, "You're now assigned to this family. The assignment is recorded.", async (q, s) => {
    await q.query("select assign_staff($1, $2, $3)", [fam, s.userId, text(fd.get("reason"), 200)]);
    return `/admin/families/${fam}`;
  });
}

export async function addHouseholdAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await run(`/admin/families/${fam}`, "Household added.", async (q) => {
    await q.query("insert into households (family_id, name) values ($1, $2)", [fam, text(fd.get("name"), 60)]);
  });
}

export async function addChildAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await run(`/admin/families/${fam}`, "Child added with a first learning profile.", async (q, s) => {
    const first = text(fd.get("first_name"), 40);
    if (first.length < 1) throw new Error("A first name is needed.");
    const month = String(fd.get("birth_month") ?? "");
    const birth = /^\d{4}-\d{2}$/.test(month) ? `${month}-01` : null;
    // The id is made here: RETURNING would be checked against the read policy
    // before the new child is visible to it.
    const childId = randomUUID();
    await q.query("insert into children (id, family_id, first_name, birth_month) values ($1, $2, $3, $4)", [childId, fam, first, birth]);
    // A first learning profile from enrollment, if the team noted one.
    const items = (k: string) => String(fd.get(k) ?? "").split(",").map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 12);
    await q.query("insert into learning_profiles (child_id, interests, goals, preferences, updated_by) values ($1, $2, $3, $4, $5)",
      [childId, items("interests"), items("goals"), items("preferences"), s.userId]);
    // Link the chosen parents (the database checks each is on this family account).
    for (const g of fd.getAll("guardian_ids").map(String).filter((v) => UUID.test(v))) {
      await q.query(
        `insert into child_guardians (child_id, user_id, relationship, can_manage_caregivers)
         select $1, $2, 'parent', fm.role = 'account_holder' from family_members fm where fm.family_id = $3 and fm.user_id = $2`,
        [childId, g, fam]);
    }
  });
}

// ---------- Invitations and permissions ----------
export async function inviteAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  let email: { to: string; subject: string; body: string } | null = null;
  await run(`/admin/families/${fam}`, "Invitation sent. The link works once and expires in 7 days.", async (q) => {
    const kind = String(fd.get("kind") ?? "caregiver");
    const to = text(fd.get("email"), 254).toLowerCase();
    const children = fd.getAll("child_ids").map(String).filter((c) => UUID.test(c));
    const household = UUID.test(String(fd.get("household_id") ?? "")) ? String(fd.get("household_id")) : null;
    const perms: Record<string, boolean> = {};
    for (const p of PERMISSIONS) perms[p.key] = fd.get(p.key) === "on";
    if (kind !== "caregiver") perms.can_manage_caregivers = fd.get("can_manage_caregivers") === "on" || kind === "account_holder";
    const token = randomToken();
    await q.query("select create_invitation($1, $2, $3, $4::uuid[], $5, $6, $7, $8::jsonb)", [
      fam, to, kind, children, token, text(fd.get("relationship"), 40) || null, household, JSON.stringify(perms),
    ]);
    const names = (await q.query<{ first_name: string }>("select first_name from children where id = any($1::uuid[]) order by first_name", [children])).rows.map((r) => r.first_name);
    email = {
      to,
      subject: "You're invited to Village Explorers",
      body: [
        names.length
          ? `You've been invited to follow ${names.join(" and ")}'s learning with Village Explorers.`
          : "You've been invited to join a family on Village Explorers.",
        "",
        `Accept the invitation: ${appOrigin()}/invite/${token}`,
        "",
        "The link works once, only for this email address, and expires in 7 days.",
        "If you weren't expecting this, you can ignore it.",
      ].join("\n"),
    };
  }, async () => {
    if (email) await sendEmail(await serviceDb(), email);
  });
}

export async function revokeInvitationAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await run(`/admin/families/${fam}`, "Invitation withdrawn.", async (q) => {
    const r = await q.query("update invitations set revoked_at = now() where id = $1 and accepted_at is null returning id", [uuid(fd.get("invitation_id"))]);
    if (!r.rows.length) throw new Error("That invitation can't be withdrawn.");
  });
}

export async function updateCaregiverAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await run(`/admin/families/${fam}`, "Permissions saved. They apply from the caregiver's next page load.", async (q) => {
    const sets = PERMISSIONS.map((p, i) => `${p.key} = $${i + 2}`).join(", ");
    const r = await q.query(`update child_caregivers set ${sets} where id = $1 returning id`, [
      uuid(fd.get("link_id")), ...PERMISSIONS.map((p) => fd.get(p.key) === "on"),
    ]);
    if (!r.rows.length) throw new Error("You can't change this caregiver's permissions.");
  });
}

export async function revokeCaregiverAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await run(`/admin/families/${fam}`, "Access removed. It ended immediately.", async (q) => {
    await q.query("select revoke_caregiver($1, $2)", [uuid(fd.get("child_id")), uuid(fd.get("user_id"))]);
  });
}

// ---------- My Explorer ----------
export async function saveProfileAction(fd: FormData) {
  const child = uuid(fd.get("child_id"));
  await run(`/admin/children/${child}`, "My Explorer profile saved.", async (q, s) => {
    await q.query(
      `insert into learning_profiles (child_id, interests, goals, preferences, routines, updated_at, updated_by)
       values ($1, $2, $3, $4, $5::jsonb, now(), $6)
       on conflict (child_id) do update set interests = excluded.interests, goals = excluded.goals,
         preferences = excluded.preferences, routines = excluded.routines, updated_at = now(), updated_by = excluded.updated_by`,
      [child, list(fd.get("interests")), list(fd.get("goals")), list(fd.get("preferences")),
       JSON.stringify({ note: text(fd.get("routines"), 600) }), s.userId],
    );
    await q.query(
      `insert into child_support_needs (child_id, needs, communication, caregiver_guidance, updated_at, updated_by)
       values ($1, $2, $3, $4, now(), $5)
       on conflict (child_id) do update set needs = excluded.needs, communication = excluded.communication,
         caregiver_guidance = excluded.caregiver_guidance, updated_at = now(), updated_by = excluded.updated_by`,
      [child, list(fd.get("needs")), text(fd.get("communication"), 300) || null, text(fd.get("caregiver_guidance"), 400) || null, s.userId],
    );
  });
}

// ---------- Weekly plans ----------
export async function createPlanAction(fd: FormData) {
  const child = uuid(fd.get("child_id"));
  await run(`/admin/children/${child}`, "Week created as a draft.", async (q, s) => {
    const week = mondayOf(String(fd.get("week_start") ?? ""));
    const { rows } = await q.query<{ id: string }>(
      "insert into weekly_plans (child_id, week_start, created_by) values ($1, $2, $3) returning id", [child, week, s.userId]);
    return `/admin/plans/${rows[0].id}`;
  });
}

export async function addPlanItemAction(fd: FormData) {
  const plan = uuid(fd.get("plan_id"));
  await run(`/admin/plans/${plan}`, "Activity added to the week.", async (q) => {
    const [master, adaptation] = String(fd.get("choice") ?? "").split(":");
    if (!UUID.test(master)) throw new Error("Choose an activity.");
    const day = String(fd.get("scheduled_on") ?? "");
    const pos = (await q.query<{ n: number }>("select coalesce(max(position), 0)::int + 1 n from plan_items where plan_id = $1", [plan])).rows[0].n;
    await q.query(
      "insert into plan_items (plan_id, master_id, adaptation_id, position, scheduled_on, personal_note) values ($1, $2, $3, $4, $5, $6)",
      [plan, master, UUID.test(adaptation ?? "") ? adaptation : null, pos, /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null, text(fd.get("personal_note"), 400) || null],
    );
  });
}

export async function removePlanItemAction(fd: FormData) {
  const plan = uuid(fd.get("plan_id"));
  await run(`/admin/plans/${plan}`, "Activity removed.", async (q) => {
    await q.query("delete from plan_items where id = $1 and plan_id = $2", [uuid(fd.get("item_id")), plan]);
  });
}

export async function publishPlanAction(fd: FormData) {
  const plan = uuid(fd.get("plan_id"));
  await run(`/admin/plans/${plan}`, "Published. The family and permitted caregivers can see this week now.", async (q) => {
    await q.query("select publish_plan($1)", [plan]);
  });
}

export async function unpublishPlanAction(fd: FormData) {
  const plan = uuid(fd.get("plan_id"));
  await run(`/admin/plans/${plan}`, "Unpublished. Families no longer see this week.", async (q) => {
    await q.query("select unpublish_plan($1)", [plan]);
  });
}

// ---------- Library ----------
function lessonBody(fd: FormData) {
  return {
    goal: text(fd.get("goal"), 300) || undefined,
    materials: lines(fd.get("materials")),
    steps: lines(fd.get("steps")),
    ask: text(fd.get("ask"), 300) || undefined,
    tip: text(fd.get("tip"), 400) || undefined,
  };
}

export async function saveMasterAction(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  await run(id ? `/admin/library/${id}` : "/admin/library/new", "Saved.", async (q, s) => {
    const title = text(fd.get("title"), 120);
    if (title.length < 3) throw new Error("Give the activity a title.");
    const vals = [
      String(fd.get("kind") ?? "activity"), title, text(fd.get("theme"), 40) || null,
      Number(fd.get("age_min") ?? 2), Number(fd.get("age_max") ?? 6), Number(fd.get("minutes") ?? 15) || null,
      JSON.stringify(lessonBody(fd)),
    ];
    if (UUID.test(id)) {
      await q.query(
        `update master_resources set kind = $2, title = $3, theme = $4, age_min = $5, age_max = $6, minutes = $7,
           body = (body - 'goal' - 'materials' - 'steps' - 'ask' - 'tip') || $8::jsonb,
           updated_at = now() where id = $1`,
        [id, ...vals],
      );
      return `/admin/library/${id}`;
    }
    const { rows } = await q.query<{ id: string }>(
      `insert into master_resources (kind, title, theme, age_min, age_max, minutes, body, created_by)
       values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8) returning id`, [...vals, s.userId]);
    return `/admin/library/${rows[0].id}`;
  });
}

export async function setMasterStatusAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  const status = String(fd.get("status"));
  await run(`/admin/library/${id}`, status === "published" ? "Published to the library." : status === "archived" ? "Archived." : "Moved back to draft.", async (q) => {
    if (!["draft", "published", "archived"].includes(status)) throw new Error("Unknown status.");
    await q.query("update master_resources set status = $2, updated_at = now() where id = $1", [id, status]);
  });
}

export async function duplicateMasterAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  await run(`/admin/library/${id}`, "Copied as a new draft. Personalise it, then publish.", async (q) => {
    const { rows } = await q.query<{ id: string }>("select duplicate_master($1) id", [id]);
    return `/admin/library/${rows[0].id}`;
  });
}

export async function saveAdaptationAction(fd: FormData) {
  const master = uuid(fd.get("master_id"));
  await run(`/admin/library/${master}`, "Version saved.", async (q, s) => {
    const label = text(fd.get("label"), 60);
    if (label.length < 2) throw new Error("Name this version, for example 'Ages 2-3'.");
    const id = String(fd.get("id") ?? "");
    const changes = JSON.stringify(lessonBody(fd));
    const status = fd.get("publish") === "on" ? "published" : "draft";
    if (UUID.test(id)) {
      await q.query("update resource_adaptations set label = $2, changes = $3::jsonb, status = $4 where id = $1 and child_id is null", [id, label, changes, status]);
    } else {
      await q.query("insert into resource_adaptations (master_id, label, changes, status, created_by) values ($1, $2, $3::jsonb, $4, $5)",
        [master, label, changes, status, s.userId]);
    }
  });
}

// ---------- Feedback loop ----------
export async function reviewFeedbackAction(fd: FormData) {
  const back = String(fd.get("back") ?? "/admin/feedback");
  await run(back.startsWith("/admin") ? back : "/admin/feedback", "Marked as reviewed. Your note is visible to the family.", async (q) => {
    await q.query("select review_feedback($1, $2, $3)", [String(fd.get("kind")), uuid(fd.get("id")), text(fd.get("note"), 600)]);
  });
}

/** Personalise the next activity for one child, informed by an observation, and add it to that child's next week. */
export async function adaptNextAction(fd: FormData) {
  const child = uuid(fd.get("child_id"));
  await run(`/admin/children/${child}/adapt`, "Personal version created and added to the week as a draft.", async (q, s) => {
    const master = uuid(fd.get("master_id"));
    const from = UUID.test(String(fd.get("from_id") ?? "")) ? String(fd.get("from_id")) : null;
    const obs = UUID.test(String(fd.get("observation_id") ?? "")) ? String(fd.get("observation_id")) : null;
    const label = text(fd.get("label"), 60) || "Personal version";
    const { rows } = await q.query<{ id: string }>("select personalize_adaptation($1, $2, $3, $4::jsonb, $5, $6) id",
      [master, child, label, JSON.stringify(lessonBody(fd)), from, obs]);
    const week = mondayOf(String(fd.get("week_start") ?? ""));
    let plan = (await q.query<{ id: string }>("select id from weekly_plans where child_id = $1 and week_start = $2", [child, week])).rows[0]?.id;
    if (!plan) {
      plan = (await q.query<{ id: string }>("insert into weekly_plans (child_id, week_start, created_by) values ($1, $2, $3) returning id", [child, week, s.userId])).rows[0].id;
    }
    const day = String(fd.get("scheduled_on") ?? "");
    const pos = (await q.query<{ n: number }>("select coalesce(max(position), 0)::int + 1 n from plan_items where plan_id = $1", [plan])).rows[0].n;
    await q.query(
      "insert into plan_items (plan_id, master_id, adaptation_id, position, scheduled_on, personal_note, informed_by) values ($1, $2, $3, $4, $5, $6, $7)",
      [plan, master, rows[0].id, pos, /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null, text(fd.get("personal_note"), 400) || null, obs],
    );
    return `/admin/plans/${plan}`;
  });
}
