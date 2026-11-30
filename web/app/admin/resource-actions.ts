"use server";

/*
  Admin: family resources (create, edit, order, preview, publish, approve,
  files), plan extras, notifications, membership test events, account
  recovery, planning time and support requests. Runs as the signed-in staff
  member; the database checks roles and assignments.
*/
import { randomBytes, randomUUID } from "node:crypto";
import { lines, list, text } from "@/lib/lesson";
import { CONTENT_TYPES, MAX_UPLOAD_BYTES, putFile, removeFile, sniff } from "@/lib/storage";
import { sendEmail } from "@/lib/email";
import { serviceDb } from "@/lib/db/server";
import { appOrigin } from "@/lib/server/env";
import { KINDS } from "@/lib/notifications";
import { COLLECTIONS, type Collection } from "@/lib/resources";
import { runStaff, safeBack, UUID, uuid } from "@/lib/server/run";

const KIND_FOR: Record<Collection, (fd: FormData) => string> = {
  around_the_table: () => "activity",
  on_the_go: () => "activity",
  coloring: () => "printable",
  picky_eater: (fd) => (fd.get("kind") === "recipe" ? "recipe" : "caregiver_guide"),
  adapted: () => "activity",
  training: () => "video",
};

/** The collection-specific fields, from the editor form. Empty values are dropped. */
function resourceBody(c: Collection, fd: FormData) {
  const t = (k: string, n = 1000) => text(fd.get(k), n) || undefined;
  const l = (k: string) => { const v = lines(fd.get(k)); return v.length ? v : undefined; };
  const body: Record<string, unknown> = {};
  if (c === "around_the_table") Object.assign(body, { card: fd.get("card") === "game" ? "game" : "topic", prompt: t("prompt", 300), toddler: t("toddler", 300), steps: l("steps") });
  if (c === "on_the_go") Object.assign(body, { setting: ["outing", "waiting", "ride"].includes(String(fd.get("setting"))) ? fd.get("setting") : undefined, steps: l("steps"), toddler: t("toddler", 300) });
  if (c === "picky_eater") Object.assign(body, { tips: l("tips"), ingredients: l("ingredients"), steps: l("steps"), vary: t("vary", 500), season: t("season", 60),
    prep_minutes: Number(fd.get("prep_minutes")) || undefined, serves: t("serves", 20) });
  if (c === "adapted") Object.assign(body, { goal: t("goal", 300), materials: l("materials"), steps: l("steps"),
    support: ["visual", "sensory", "movement", "communication"].includes(String(fd.get("support"))) ? fd.get("support") : undefined });
  if (c === "training") {
    const url = text(fd.get("video_url"), 500);
    if (url && !/^https:\/\/[^\s<>"]+$/.test(url)) throw new Error("The video link must start with https://");
    const captions = text(fd.get("captions"), 20000);
    if (captions && !captions.startsWith("WEBVTT")) throw new Error("Captions must be in WebVTT format (the text starts with WEBVTT).");
    Object.assign(body, { category: t("category", 40), age_band: t("age_band", 40), video_url: url || undefined, transcript: t("transcript", 20000), captions: captions || undefined });
  }
  return JSON.parse(JSON.stringify(body));
}

export async function saveResourceAction(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  const c = String(fd.get("collection") ?? "") as Collection;
  await runStaff(UUID.test(id) ? `/admin/resources/${id}` : `/admin/resources/new?collection=${encodeURIComponent(c)}`, "Saved.", async (q, s) => {
    if (!(c in COLLECTIONS)) throw new Error("Unknown collection.");
    const title = text(fd.get("title"), 120);
    if (title.length < 2) throw new Error("Give it a title.");
    const body = resourceBody(c, fd);
    if (c === "around_the_table" && !body.prompt) throw new Error("Write the card's prompt.");
    const vals = [KIND_FOR[c](fd), title, text(fd.get("theme"), 40) || null, Number(fd.get("age_min") ?? 1), Number(fd.get("age_max") ?? 8),
      Number(fd.get("minutes")) || null, text(fd.get("summary"), 500), list(fd.get("tags")).slice(0, 10), Number(fd.get("position")) || 0, JSON.stringify(body)];
    if (UUID.test(id)) {
      // Keep keys this editor doesn't show (for example Try It Another Way) by merging.
      await q.query(
        `update master_resources set kind = $2, title = $3, theme = $4, age_min = $5, age_max = $6, minutes = $7, summary = $8, tags = $9,
           position = $10, body = (body - 'card' - 'prompt' - 'toddler' - 'steps' - 'setting' - 'tips' - 'ingredients' - 'vary' - 'season'
             - 'prep_minutes' - 'serves' - 'goal' - 'materials' - 'support' - 'category' - 'age_band' - 'video_url' - 'transcript' - 'captions') || $11::jsonb,
           updated_at = now() where id = $1 and collection = $12`, [id, ...vals, c]);
      return `/admin/resources/${id}`;
    }
    // New resources are drafts and marked as Bianca and Alex's own (not sample).
    const r = (await q.query<{ id: string }>(
      `insert into master_resources (kind, title, theme, age_min, age_max, minutes, summary, tags, position, body, collection, created_by, status)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, 'draft') returning id`, [...vals, c, s.userId])).rows[0];
    return `/admin/resources/${r.id}`;
  });
}

export async function setResourceStatusAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  const status = String(fd.get("status"));
  await runStaff(`/admin/resources/${id}`, status === "published" ? "Published. Families with family resources can see it now." : status === "archived" ? "Archived." : "Back to draft; families no longer see it.", async (q) => {
    if (!["draft", "published", "archived"].includes(status)) throw new Error("Unknown status.");
    await q.query("select publish_resource($1, $2::publish_status)", [id, status]);
  });
}

export async function approveResourceAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  await runStaff(`/admin/resources/${id}`, "Marked as your own content. The Sample label is gone.", async (q) => {
    await q.query("select approve_resource($1)", [id]);
  });
}

export async function moveResourceAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  const dir = fd.get("dir") === "up" ? -1 : 1;
  const c = String(fd.get("collection") ?? "");
  await runStaff(`/admin/resources?collection=${c}`, "Order updated.", async (q) => {
    // Renumber the collection in its current order, then swap with the neighbour.
    const rows = (await q.query<{ id: string }>(
      "select id from master_resources where collection = $1 and status <> 'archived' order by position, title", [c])).rows.map((r) => r.id);
    const i = rows.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= rows.length) return;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    for (let k = 0; k < rows.length; k++) await q.query("update master_resources set position = $2 where id = $1", [rows[k], (k + 1) * 10]);
  });
}

export async function uploadResourceFileAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  await runStaff(`/admin/resources/${id}`, "File uploaded.", async (q, s) => {
    const f = fd.get("file");
    if (!(f instanceof File) || f.size === 0) throw new Error("Choose a file.");
    if (f.size > MAX_UPLOAD_BYTES) throw new Error("Files can be up to 5 MB.");
    const bytes = new Uint8Array(await f.arrayBuffer());
    const kind = sniff(bytes);
    if (!kind) throw new Error("Please upload a PDF, JPEG, PNG or WebP file.");
    const fid = randomUUID();
    const path = `library/${id}/${fid}.${kind}`;
    await q.query("insert into library_files (id, master_id, storage_path, filename, content_type, uploaded_by) values ($1, $2, $3, $4, $5, $6)",
      [fid, id, path, text(f.name, 120) || `sheet.${kind}`, CONTENT_TYPES[kind], s.userId]);
    await putFile(path, bytes);
  });
}

export async function removeResourceFileAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  const file = uuid(fd.get("file_id"));
  let path: string | null = null;
  await runStaff(`/admin/resources/${id}`, "File removed.", async (q) => {
    path = (await q.query<{ storage_path: string }>("delete from library_files where id = $1 and master_id = $2 returning storage_path", [file, id])).rows[0]?.storage_path ?? null;
  }, async () => { if (path) await removeFile(path); });
}

/** Learning library: Try It Another Way and related resources on an activity. */
export async function saveAnotherWayAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  await runStaff(`/admin/library/${id}`, "Saved.", async (q) => {
    const another = JSON.parse(JSON.stringify({
      shorter: text(fd.get("shorter"), 500) || undefined, swaps: text(fd.get("swaps"), 500) || undefined, siblings: text(fd.get("siblings"), 500) || undefined,
    }));
    const related = fd.getAll("related").map(String).filter((v) => UUID.test(v) && v !== id).slice(0, 12);
    await q.query(
      `update master_resources set body = case when $2::jsonb = '{}'::jsonb then body - 'another_way' else body || jsonb_build_object('another_way', $2::jsonb) end,
         related = $3::uuid[], updated_at = now() where id = $1`, [id, JSON.stringify(another), related]);
  });
}

/** Weekly plan: featured Around the Table card and the Weekend Preview note. */
export async function savePlanExtrasAction(fd: FormData) {
  const plan = uuid(fd.get("plan_id"));
  await runStaff(`/admin/plans/${plan}`, "Saved.", async (q) => {
    const card = String(fd.get("featured_card") ?? "");
    if (card && UUID.test(card)) {
      const ok = (await q.query("select 1 from master_resources where id = $1 and collection = 'around_the_table' and status = 'published'", [card])).rows.length;
      if (!ok) throw new Error("Choose a published Around the Table card.");
    }
    await q.query("update weekly_plans set featured_card = $2, weekend_note = $3 where id = $1",
      [plan, UUID.test(card) ? card : null, text(fd.get("weekend_note"), 1000) || null]);
  });
}

// ---------- Notifications ----------
export async function staffMarkReadAction(fd: FormData) {
  const one = String(fd.get("id") ?? "");
  const go = safeBack(fd.get("href"), "/admin", "");
  await runStaff("/admin/notifications", one ? "Marked as read." : "All caught up.", async (q) => {
    await q.query("select mark_notifications_read($1)", [UUID.test(one) ? [one] : null]);
    if (go) return go;
  });
}

export async function staffSavePreferencesAction(fd: FormData) {
  await runStaff("/admin/account#notifications", "Notification choices saved.", async (q, s) => {
    for (const kind of Object.keys(KINDS).filter((k) => KINDS[k].staff)) {
      await q.query(
        `insert into notification_preferences (user_id, kind, in_app, email) values ($1, $2, $3, $4)
         on conflict (user_id, kind) do update set in_app = excluded.in_app, email = excluded.email, updated_at = now()`,
        [s.userId, kind, fd.get(`in_app_${kind}`) === "on", fd.get(`email_${kind}`) === "on"]);
    }
  });
}

// ---------- Membership (test mode) ----------
export async function recordTestBillingAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  const kind = String(fd.get("kind") ?? "");
  const plan = String(fd.get("plan") ?? "");
  await runStaff(`/admin/families/${fam}#membership`, "Test billing event recorded. No real payment was made.", async (q) => {
    await q.query("select record_test_billing_event($1, $2, $3)", [fam, kind, /^tier_(9|29|99)$/.test(plan) ? plan : null]);
  });
}

// ---------- Account recovery (two admins) ----------
export async function openRecoveryAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await runStaff(`/admin/families/${fam}#recovery`, "Recovery opened. A different owner or admin must approve it.", async (q) => {
    await q.query("select open_account_recovery($1, $2, $3, $4)", [uuid(fd.get("user_id")), fam, text(fd.get("new_email"), 254), text(fd.get("verification"), 2000)]);
  });
}

export async function approveRecoveryAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  const id = uuid(fd.get("id"));
  let mail: { to: string; subject: string; body: string } | null = null;
  await runStaff(`/admin/families/${fam}#recovery`, "Approved. The old account's access ended and an invitation went to the new address.", async (q) => {
    const r = (await q.query<{ r: { email: string; kind: string; child_ids: string[]; relationship: string } }>("select approve_account_recovery($1) r", [id])).rows[0].r;
    const token = randomBytes(32).toString("base64url");
    await q.query("select create_invitation($1, $2, $3, $4::uuid[], $5, $6)", [fam, r.email, r.kind, r.child_ids, token, r.relationship]);
    mail = {
      to: r.email,
      subject: "Your Village Explorers access",
      body: [
        "The Village Explorers team restored your access at this address.",
        "",
        `Open this link to sign in and accept: ${appOrigin()}/invite/${token}`,
        "",
        "The link works once, only for this email address, and expires in 7 days.",
        "If you didn't ask for this, reply to let the team know.",
      ].join("\n"),
    };
  }, async () => { if (mail) await sendEmail(await serviceDb(), mail); });
}

export async function cancelRecoveryAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await runStaff(`/admin/families/${fam}#recovery`, "Recovery cancelled.", async (q) => {
    await q.query("select cancel_account_recovery($1)", [uuid(fd.get("id"))]);
  });
}

// ---------- Planning time ($99 tier) ----------
export async function logPlanningTimeAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await runStaff(`/admin/families/${fam}#planning-time`, "Time logged.", async (q) => {
    const minutes = Math.round(Number(fd.get("minutes")));
    if (!(minutes >= 1 && minutes <= 600)) throw new Error("Enter between 1 and 600 minutes.");
    const child = String(fd.get("child_id") ?? "");
    await q.query("insert into planning_time (family_id, child_id, minutes, note) values ($1, $2, $3, $4)",
      [fam, UUID.test(child) ? child : null, minutes, text(fd.get("note"), 300)]);
  });
}

// ---------- Support requests ----------
export async function updateSupportAction(fd: FormData) {
  await runStaff("/admin/operations#support", "Support request updated.", async (q) => {
    await q.query("select update_support_request($1, $2, $3)", [uuid(fd.get("id")), String(fd.get("status") ?? ""), text(fd.get("note"), 2000)]);
  });
}

// ---------- Technical: unsent form files ----------
export async function cleanupFilesAction() {
  let paths: string[] = [];
  await runStaff("/admin/technical#cleanup", "Clean-up finished.", async (q) => {
    paths = (await q.query<{ p: string }>("select cleanup_abandoned_form_files() p")).rows.map((r) => r.p);
    return `/admin/technical?ok=${encodeURIComponent(paths.length ? `Removed ${paths.length} unsent file${paths.length === 1 ? "" : "s"}.` : "Nothing to clean up.")}#cleanup`;
  }, async () => { for (const p of paths) await removeFile(p).catch((e) => console.error("file removal failed", e)); });
}

// ---------- Content review ----------
export async function approveFormTemplateAction(fd: FormData) {
  await runStaff("/admin/content", "Marked as your own. The Sample label is gone.", async (q) => {
    await q.query("select approve_form_template($1)", [uuid(fd.get("id"))]);
  });
}

export async function approveResourceFromReviewAction(fd: FormData) {
  await runStaff("/admin/content", "Marked as your own. The Sample label is gone.", async (q) => {
    await q.query("select approve_resource($1)", [uuid(fd.get("id"))]);
  });
}

export async function archiveFromReviewAction(fd: FormData) {
  const kind = String(fd.get("kind") ?? "");
  await runStaff("/admin/content", "Archived. Families no longer see it; plans already sent keep it.", async (q) => {
    const id = uuid(fd.get("id"));
    if (kind === "form") await q.query("update form_templates set status = 'archived' where id = $1", [id]);
    else await q.query("select publish_resource($1, 'archived')", [id]);
  });
}

export async function archiveAllSamplesAction(fd: FormData) {
  await runStaff("/admin/content", "", async (q) => {
    if (fd.get("confirm") !== "on") throw new Error("Tick the box to confirm you want to archive every remaining sample.");
    const n = (await q.query<{ n: number }>("select archive_remaining_samples() n")).rows[0].n;
    return `/admin/content?ok=${encodeURIComponent(`Archived ${n} sample item${n === 1 ? "" : "s"}. Plans already sent to families keep theirs.`)}`;
  });
}

// ---------- Founder tour ----------
export async function tourStepAction(fd: FormData) {
  const step = String(fd.get("step") ?? "");
  const done = fd.get("done") === "1";
  await runStaff("/admin/help#tour", done ? "Step ticked off." : "Step reopened.", async (q) => {
    if (!/^[a-z_]{2,40}$/.test(step)) throw new Error("Unknown step.");
    if (done) await q.query("insert into staff_onboarding (step) values ($1) on conflict do nothing", [step]);
    else await q.query("delete from staff_onboarding where user_id = auth.uid() and step = $1", [step]);
  });
}
