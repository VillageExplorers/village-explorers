"use server";

/*
  Family portal actions. Each one re-reads the session and runs as that adult
  under row-level security. The server checks the same child permission first
  so it can refuse clearly; the database refuses regardless.
*/
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Queryable } from "@/lib/db/withUser";
import { requireChildPermission } from "@/lib/db/withUser";
import { asUser } from "@/lib/db/server";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import type { Session } from "@/lib/auth/service";
import { friendly, list, mondayOf, PARTICIPATION, text, todayISO } from "@/lib/lesson";
import { MAX_UPLOAD_BYTES, putFile, removeFile, sniff, CONTENT_TYPES } from "@/lib/storage";
import { answersFrom, notifyNewMessage, type FormField } from "@/lib/comms";

const UUID = /^[0-9a-f-]{36}$/i;
const uuid = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  if (!UUID.test(s)) throw new Error("Something was missing from the form.");
  return s;
};
const withMsg = (path: string, key: "ok" | "error", msg: string) => `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`;

async function run(
  back: string, ok: string, fn: (q: Queryable, s: Session) => Promise<string | void>,
  afterCommit?: (s: Session) => Promise<void>,
): Promise<never> {
  const s = await requireFamilySession();
  let dest = back;
  try {
    const r = await asUser(asSessionUser(s), (q) => fn(q, s));
    if (r) dest = r;
    // Notifications go out only once the change is committed.
    if (afterCommit) await afterCommit(s).catch((e) => console.error("notification failed", e));
  } catch (e) {
    redirect(withMsg(back, "error", friendly(e)));
  }
  revalidatePath("/portal", "layout");
  redirect(withMsg(dest, "ok", ok));
}

export async function saveMaterialsAction(fd: FormData) {
  const child = uuid(fd.get("child_id"));
  const item = uuid(fd.get("item_id"));
  await run(`/portal/children/${child}/activity/${item}`, "Checklist saved.", async (q, s) => {
    await requireChildPermission(q, child, "view_plan");
    const checked = fd.getAll("material").map((m) => String(m).slice(0, 120)).slice(0, 40);
    await q.query(
      `insert into plan_item_progress (plan_item_id, child_id, materials_checked, updated_by, updated_at) values ($1, $2, $3, $4, now())
       on conflict (plan_item_id) do update set materials_checked = excluded.materials_checked, updated_by = excluded.updated_by, updated_at = now()`,
      [item, child, checked, s.userId],
    );
  });
}

export async function completeActivityAction(fd: FormData) {
  const child = uuid(fd.get("child_id"));
  const item = uuid(fd.get("item_id"));
  await run(`/portal/children/${child}/activity/${item}`, "Thank you. Your note is on its way to the Village Explorers team.", async (q, s) => {
    const participation = String(fd.get("participation") ?? "");
    if (!(participation in PARTICIPATION)) throw new Error("Choose how it went.");
    const body = text(fd.get("body"), 2000);
    let obsId: string | null = null;
    if (body) {
      obsId = (await q.query<{ id: string }>(
        `insert into observations (child_id, author_id, plan_item_id, body, interests, discoveries)
         values ($1, $2, $3, $4, $5, $6) returning id`,
        [child, s.userId, item, body, list(fd.get("interests")).map((i) => i.toLowerCase()), text(fd.get("discoveries"), 600) || null],
      )).rows[0].id;
    }
    await q.query(
      "insert into activity_completions (plan_item_id, child_id, completed_by, participation, observation_id) values ($1, $2, $3, $4, $5)",
      [item, child, s.userId, participation, obsId],
    );
    return `/portal/children/${child}/tracker`;
  });
}

export async function checkInAction(fd: FormData) {
  const child = uuid(fd.get("child_id"));
  await run(`/portal/children/${child}/check-in`, "Check-in sent. Thank you.", async (q, s) => {
    const mood = String(fd.get("mood") ?? "");
    const ci = (await q.query<{ id: string }>(
      "insert into weekly_checkins (child_id, week_start, author_id, mood, highlights, tricky, next_week) values ($1, $2, $3, $4, $5, $6, $7) returning id",
      [child, mondayOf(todayISO()), s.userId, ["sunny", "mixed", "cloudy"].includes(mood) ? mood : null,
       text(fd.get("highlights"), 1000) || null, text(fd.get("tricky"), 1000) || null, text(fd.get("next_week"), 1000) || null],
    )).rows[0].id;
    const picked = fd.getAll("highlight_ids").map(String).filter((v) => UUID.test(v)).slice(0, 10);
    if (picked.length) await q.query("select attach_highlights($1, $2::uuid[])", [ci, picked]);
  });
}

export async function uploadPhotoAction(fd: FormData) {
  const child = uuid(fd.get("child_id"));
  await run(`/portal/children/${child}/photos`, "Photo added.", async (q, s) => {
    await requireChildPermission(q, child, "upload_photos");
    const file = fd.get("photo");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a photo to upload.");
    if (file.size > MAX_UPLOAD_BYTES) throw new Error("Photos can be up to 5 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = sniff(bytes);
    if (!kind || kind === "pdf") throw new Error("Please upload a JPEG, PNG or WebP image.");
    const fam = (await q.query<{ family_id: string }>("select family_id from children where id = $1", [child])).rows[0]?.family_id;
    if (!fam) throw new Error("Child not found.");
    const id = randomUUID();
    const path = `${fam}/${child}/${id}.${kind}`;
    // The row is checked by row-level security (permission and photo consent) before the file is written.
    await q.query(
      `insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, share_with_caregivers)
       values ($1, $2, $3, 'photo', $4, $5, $6, $7, $8)`,
      [id, fam, child, path, text(file.name, 120) || `photo.${kind}`, CONTENT_TYPES[kind], s.userId, fd.get("share") === "caregivers"],
    );
    await putFile(path, bytes);
  });
}

export async function recordConsentAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await run("/portal/account", "Your choice is recorded. It applies straight away.", async (q, s) => {
    const type = String(fd.get("type"));
    if (!["photo_storage", "photo_sharing_with_caregivers"].includes(type)) throw new Error("Unknown consent.");
    const child = UUID.test(String(fd.get("child_id") ?? "")) ? String(fd.get("child_id")) : null;
    await q.query(
      "insert into consent_records (family_id, child_id, type, granted, policy_version, recorded_by) values ($1, $2, $3, $4, 'draft-0.1', $5)",
      [fam, child, type, fd.get("granted") === "true", s.userId],
    );
  });
}

export async function updateNameAction(fd: FormData) {
  await run("/portal/account", "Name updated.", async (q, s) => {
    const name = text(fd.get("display_name"), 80);
    if (name.length < 2) throw new Error("Please enter a name.");
    await q.query("update profiles set display_name = $2 where id = $1", [s.userId, name]);
  });
}

export async function requestDeletionAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await run("/portal/account", "Deletion requested. Everything will be removed after 30 days unless you cancel.", async (q) => {
    if (fd.get("confirm") !== "on") throw new Error("Tick the box to confirm.");
    await q.query("select request_family_deletion($1)", [fam]);
  });
}

export async function cancelDeletionAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await run("/portal/account", "Deletion cancelled. Nothing will be removed.", async (q) => {
    await q.query("select cancel_family_deletion($1)", [fam]);
  });
}

// ---------- Messages ----------
export async function startThreadAction(fd: FormData) {
  const target = String(fd.get("target") ?? "");
  let threadId = "";
  await run("/portal/messages/new", "Message sent.", async (q, s) => {
    const subject = text(fd.get("subject"), 120);
    const body = text(fd.get("body"), 5000);
    if (subject.length < 2) throw new Error("Add a short subject.");
    if (!body) throw new Error("Write your message.");
    const chosen = String(fd.get("audience") ?? "");
    const audience = chosen === "private" || chosen === "admins" ? chosen : "circle";
    let fam: string;
    let child: string | null = null;
    if (target.startsWith("family:")) {
      fam = uuid(target.slice(7));
    } else {
      child = uuid(target.slice(6));
      fam = (await q.query<{ family_id: string }>("select family_id from children where id = $1", [child])).rows[0]?.family_id ?? "";
      if (!fam) throw new Error("Choose who the message is about.");
    }
    threadId = randomUUID();
    // Row-level security decides whether this person may start a thread here.
    await q.query(
      "insert into message_threads (id, family_id, child_id, subject, created_by, audience) values ($1, $2, $3, $4, $5, $6)",
      [threadId, fam, child, subject, s.userId, child || audience === "admins" ? audience : "private"]);
    await q.query("insert into messages (thread_id, author_id, body) values ($1, $2, $3)", [threadId, s.userId, body]);
    return `/portal/messages/${threadId}`;
  }, (s) => notifyNewMessage(threadId, s.userId, s.displayName ?? "A family member"));
}

export async function replyAction(fd: FormData) {
  const thread = uuid(fd.get("thread_id"));
  await run(`/portal/messages/${thread}`, "Reply sent.", async (q, s) => {
    const body = text(fd.get("body"), 5000);
    if (!body) throw new Error("Write your reply.");
    await q.query("insert into messages (thread_id, author_id, body) values ($1, $2, $3)", [thread, s.userId, body]);
  }, (s) => notifyNewMessage(thread, s.userId, s.displayName ?? "A family member"));
}

// ---------- Forms & Documents ----------
/**
 * The answers on a submitted form, with any newly chosen files stored
 * privately and attached to the form first (the database checks this
 * person may answer it). A file question's answer is the file's id.
 */
async function collectAnswers(q: Queryable, req: string, fd: FormData) {
  const r = (await q.query<{ fields: FormField[]; family_id: string; child_id: string | null }>(
    "select fields, family_id, child_id from form_requests where id = $1", [req])).rows[0];
  if (!r) throw new Error("Form not found.");
  const answers = answersFrom(fd, r.fields);
  for (const f of r.fields.filter((x) => x.type === "file")) {
    const file = fd.get(`f_${f.key}`);
    if (!(file instanceof File) || file.size === 0) continue;
    if (file.size > MAX_UPLOAD_BYTES) throw new Error(`"${f.label}": files can be up to 5 MB.`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = sniff(bytes);
    if (!kind) throw new Error(`"${f.label}": please upload a PDF, JPEG, PNG or WebP file.`);
    const id = randomUUID();
    // Same private layout as every other family file; the database links it to this form.
    const path = `${r.family_id}/${r.child_id ?? "family"}/${id}.${kind}`;
    await q.query("select attach_form_file($1, $2, $3, $4, $5)", [req, id, path, text(file.name, 120) || `file.${kind}`, CONTENT_TYPES[kind]]);
    await putFile(path, bytes);
    answers[f.key] = id;
  }
  return answers;
}

/** Files this person uploaded to the form that their answers no longer use (replaced before sending). */
async function discardReplaced(q: Queryable, req: string) {
  return (await q.query<{ p: string }>("select discard_replaced_form_files($1) p", [req])).rows.map((r) => r.p);
}
const removeAll = async (paths: string[]) => { for (const p of paths) await removeFile(p).catch((e) => console.error("file removal failed", e)); };

export async function submitFormAction(fd: FormData) {
  const req = uuid(fd.get("request_id"));
  let stale: string[] = [];
  await run(`/portal/forms/${req}`, "Form sent to the Village Explorers team. Thank you.", async (q) => {
    await q.query("select submit_form($1, $2, $3)", [req, await collectAnswers(q, req, fd), text(fd.get("signed_name"), 120)]);
    stale = await discardReplaced(q, req);
    return "/portal/forms";
  }, () => removeAll(stale));
}

export async function saveFormDraftAction(fd: FormData) {
  const req = uuid(fd.get("request_id"));
  let stale: string[] = [];
  await run(`/portal/forms/${req}`, "Draft saved. Only the people who can fill in this form can see it; the team sees it once you send it.", async (q) => {
    await q.query("select save_form_draft($1, $2)", [req, await collectAnswers(q, req, fd)]);
    stale = await discardReplaced(q, req);
  }, () => removeAll(stale));
}

export async function uploadFamilyDocumentAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await run("/portal/forms", "Document added. Only your family and the Village Explorers team can see it.", async (q, s) => {
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a file to upload.");
    if (file.size > MAX_UPLOAD_BYTES) throw new Error("Files can be up to 5 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = sniff(bytes);
    if (!kind) throw new Error("Please upload a PDF, JPEG, PNG or WebP file.");
    const id = randomUUID();
    const path = `${fam}/family/${id}.${kind}`;
    await q.query(
      `insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, share_with_caregivers)
       values ($1, $2, null, 'family_document', $3, $4, $5, $6, false)`,
      [id, fam, path, text(file.name, 120) || `document.${kind}`, CONTENT_TYPES[kind], s.userId]);
    await putFile(path, bytes);
  });
}
