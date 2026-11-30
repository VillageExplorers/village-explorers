"use server";

/*
  Admin actions for messages, Forms & Documents, inquiries and operating
  costs. Same pattern as actions.ts: re-check the staff session (with MFA),
  run as that staff member under row-level security, side effects after commit.
*/
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Queryable } from "@/lib/db/withUser";
import { asUser, serviceDb } from "@/lib/db/server";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import type { Session } from "@/lib/auth/service";
import { randomToken } from "@/lib/auth/crypto";
import { sendEmail, type Email } from "@/lib/email";
import { appOrigin } from "@/lib/server/env";
import { friendly, text } from "@/lib/lesson";
import { notifyNewMessage, type FormField } from "@/lib/comms";
import { CONTENT_TYPES, MAX_UPLOAD_BYTES, putFile, sniff } from "@/lib/storage";

const UUID = /^[0-9a-f-]{36}$/i;
const uuid = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  if (!UUID.test(s)) throw new Error("Something was missing from the form.");
  return s;
};
const optUuid = (v: FormDataEntryValue | null) => (UUID.test(String(v ?? "")) ? String(v) : null);
const withMsg = (path: string, key: "ok" | "error", msg: string) => `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`;

async function run(
  back: string, ok: string, fn: (q: Queryable, s: Session) => Promise<string | void>,
  afterCommit?: (s: Session) => Promise<void>,
): Promise<never> {
  const s = await requireStaff();
  let dest = back;
  try {
    const r = await asUser(asSessionUser(s), (q) => fn(q, s));
    if (r) dest = r;
    if (afterCommit) await afterCommit(s).catch((e) => console.error("after-commit step failed", e));
  } catch (e) {
    redirect(withMsg(back, "error", friendly(e)));
  }
  revalidatePath("/admin", "layout");
  redirect(withMsg(dest, "ok", ok));
}

// ---------- Messages ----------
export async function staffStartThreadAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  const threadId = randomUUID();
  await run(`/admin/families/${fam}`, "Message sent.", async (q, s) => {
    const subject = text(fd.get("subject"), 120);
    const body = text(fd.get("body"), 5000);
    if (subject.length < 2 || !body) throw new Error("Add a subject and a message.");
    const child = optUuid(fd.get("child_id"));
    await q.query(
      "insert into message_threads (id, family_id, child_id, subject, created_by, audience) values ($1, $2, $3, $4, $5, $6)",
      [threadId, fam, child, subject, s.userId, child && fd.get("audience") !== "private" ? "circle" : "private"]);
    await q.query("insert into messages (thread_id, author_id, body) values ($1, $2, $3)", [threadId, s.userId, body]);
    return `/admin/messages/${threadId}`;
  }, (s) => notifyNewMessage(threadId, s.userId, s.displayName ?? "Village Explorers"));
}

export async function staffReplyAction(fd: FormData) {
  const thread = uuid(fd.get("thread_id"));
  await run(`/admin/messages/${thread}`, "Reply sent.", async (q, s) => {
    const body = text(fd.get("body"), 5000);
    if (!body) throw new Error("Write your reply.");
    await q.query("insert into messages (thread_id, author_id, body) values ($1, $2, $3)", [thread, s.userId, body]);
  }, (s) => notifyNewMessage(thread, s.userId, s.displayName ?? "Village Explorers"));
}

export async function closeThreadAction(fd: FormData) {
  const thread = uuid(fd.get("thread_id"));
  const reopen = fd.get("reopen") === "1";
  await run(`/admin/messages/${thread}`, reopen ? "Conversation reopened." : "Conversation closed.", async (q) => {
    const r = await q.query("update message_threads set closed_at = $2 where id = $1 returning id", [thread, reopen ? null : new Date().toISOString()]);
    if (!r.rows.length) throw new Error("Conversation not found.");
  });
}

// ---------- Forms ----------
const FIELD_TYPES: FormField["type"][] = ["text", "long_text", "yes_no", "date", "file"];

/** The builder posts rows label_N / type_N / required_N; blank labels are skipped. */
function fieldsFrom(fd: FormData): FormField[] {
  const out: FormField[] = [];
  const used = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const label = text(fd.get(`label_${i}`), 200);
    if (!label) continue;
    const type = String(fd.get(`type_${i}`) ?? "text") as FormField["type"];
    if (!FIELD_TYPES.includes(type)) throw new Error(`Unknown question type for "${label}".`);
    let key = text(fd.get(`key_${i}`), 40) || label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30) || `q${i}`;
    if (!/^[a-z]/.test(key)) key = `q_${key}`.slice(0, 40);
    let unique = key;
    for (let n = 2; used.has(unique); n++) unique = `${key}_${n}`.slice(0, 40);
    used.add(unique);
    out.push({ key: unique, label, type, required: fd.get(`required_${i}`) === "on" });
  }
  if (!out.length) throw new Error("Add at least one question.");
  return out;
}

export async function saveFormTemplateAction(fd: FormData) {
  const id = optUuid(fd.get("id"));
  const back = id ? `/admin/forms/templates/${id}` : "/admin/forms/templates/new";
  await run(back, "Form saved.", async (q, s) => {
    const title = text(fd.get("title"), 120);
    if (title.length < 3) throw new Error("Give the form a title.");
    const scope = fd.get("scope") === "child" ? "child" : "family";
    const fields = JSON.stringify(fieldsFrom(fd));
    const args = [title, text(fd.get("description"), 1000), scope, fields, fd.get("requires_signature") === "on"];
    if (id) {
      // Editing changes the version; forms already sent keep their own copy of the questions.
      const r = await q.query(
        `update form_templates set title = $2, description = $3, scope = $4, fields = $5::jsonb, requires_signature = $6,
                version = version + 1, updated_at = now() where id = $1 returning id`, [id, ...args]);
      if (!r.rows.length) throw new Error("Only owners and admins can edit forms.");
      return `/admin/forms/templates/${id}`;
    }
    const newId = randomUUID();
    await q.query(
      `insert into form_templates (id, title, description, scope, fields, requires_signature, created_by)
       values ($1, $2, $3, $4, $5::jsonb, $6, $7)`, [newId, ...args, s.userId]);
    return `/admin/forms/templates/${newId}`;
  });
}

export async function setFormTemplateStatusAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  const status = String(fd.get("status"));
  await run(`/admin/forms/templates/${id}`, status === "published" ? "Published. You can now send it to families." : "Form moved back to drafts.", async (q) => {
    if (!["draft", "published", "archived"].includes(status)) throw new Error("Unknown status.");
    const r = await q.query("update form_templates set status = $2::publish_status, updated_at = now() where id = $1 returning id", [id, status]);
    if (!r.rows.length) throw new Error("Only owners and admins can publish forms.");
  });
}

export async function sendFormAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  const assignee = optUuid(fd.get("assignee_id"));
  await run(`/admin/families/${fam}`, assignee ? "Form sent to the person you chose. They'll see it under Forms." : "Form sent. The family will see it under Forms.", async (q) => {
    const due = /^\d{4}-\d{2}-\d{2}$/.test(String(fd.get("due_on") ?? "")) ? String(fd.get("due_on")) : null;
    await q.query("select send_form($1, $2, $3, $4::date, $5)", [uuid(fd.get("template_id")), fam, optUuid(fd.get("child_id")), due, assignee]);
  });
}

export async function reviewFormAction(fd: FormData) {
  const req = uuid(fd.get("request_id"));
  const decision = String(fd.get("decision"));
  const label: Record<string, string> = { accepted: "Form accepted.", returned: "Sent back to the family with your note.", cancelled: "Form cancelled." };
  await run(`/admin/forms/requests/${req}`, label[decision] ?? "Saved.", async (q) => {
    await q.query("select review_form($1, $2, $3)", [req, decision, text(fd.get("note"), 1000)]);
  });
}

// ---------- Documents ----------
export async function staffUploadDocumentAction(fd: FormData) {
  const fam = uuid(fd.get("family_id"));
  await run(`/admin/families/${fam}`, "Document uploaded.", async (q, s) => {
    const kind = String(fd.get("kind"));
    if (!["learning_packet", "consent_form", "family_document"].includes(kind)) throw new Error("Choose a document type.");
    let child = optUuid(fd.get("child_id"));
    // "childId:userId": share with one caregiver of that child.
    const [swChild, swUser] = String(fd.get("shared_with") ?? "").split(":");
    const sharedWith = optUuid(swUser ?? null);
    if (sharedWith) {
      if (child && child !== swChild) throw new Error("That caregiver looks after a different child. Choose the same child in For.");
      child = optUuid(swChild);
      const ok = await q.query("select 1 from child_caregivers where child_id = $1 and user_id = $2 and status = 'active'", [child, sharedWith]);
      if (!ok.rows.length) throw new Error("That caregiver no longer has access to this child.");
    }
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a file.");
    if (file.size > MAX_UPLOAD_BYTES) throw new Error("Files can be up to 5 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const ext = sniff(bytes);
    if (!ext) throw new Error("Please upload a PDF, JPEG, PNG or WebP file.");
    const id = randomUUID();
    const path = `${fam}/${child ?? "family"}/${id}.${ext}`;
    await q.query(
      `insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, share_with_caregivers, shared_with_user)
       values ($1, $2, $3, $4::document_kind, $5, $6, $7, $8, $9, $10)`,
      [id, fam, child, kind, path, text(file.name, 120) || `document.${ext}`, CONTENT_TYPES[ext], s.userId,
       !sharedWith && fd.get("share") === "caregivers", sharedWith]);
    await putFile(path, bytes);
  });
}

// ---------- Inquiries ----------
export async function updateInquiryAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  await run(`/admin/inquiries/${id}`, "Inquiry updated.", async (q) => {
    await q.query("select update_inquiry($1, $2, $3)", [id, String(fd.get("status")), text(fd.get("notes"), 5000)]);
  });
}

export async function approveInquiryAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  await run(`/admin/inquiries/${id}`, "Approved. You can now create their family account.", async (q) => {
    await q.query("select approve_inquiry($1)", [id]);
  });
}

export async function completeEnrollmentAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  await run(`/admin/inquiries/${id}`, "Enrollment complete. Welcome to the family!", async (q) => {
    await q.query("select complete_enrollment($1)", [id]);
  });
}

/** Create the family from an inquiry, then email the account holder invitation once it commits. */
export async function convertInquiryAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  let email: Email | null = null;
  await run(`/admin/inquiries/${id}`, "Family created and the invitation is on its way.", async (q) => {
    const inq = (await q.query<{ email: string; parent_name: string }>("select email, parent_name from inquiries where id = $1", [id])).rows[0];
    if (!inq) throw new Error("Inquiry not found.");
    const fam = (await q.query<{ id: string }>("select convert_inquiry($1, $2, $3) id",
      [id, text(fd.get("family_name"), 80), String(fd.get("plan") ?? "")])).rows[0].id;
    const token = randomToken();
    await q.query("select create_invitation($1, $2, 'account_holder', '{}'::uuid[], $3, 'parent', null, $4::jsonb)",
      [fam, inq.email, token, JSON.stringify({ can_manage_caregivers: true })]);
    email = {
      to: inq.email,
      subject: "Your Village Explorers family account is ready",
      body: [
        `Hello ${inq.parent_name},`,
        "",
        "Thank you for your interest in Village Explorers. We've set up your family account.",
        "",
        `Accept the invitation: ${appOrigin()}/invite/${token}`,
        "",
        "The link works once, only for this email address, and expires in 7 days.",
      ].join("\n"),
    };
    return `/admin/families/${fam}`;
  }, async () => {
    if (email) await sendEmail(await serviceDb(), email);
  });
}

// ---------- Operating costs ----------
export async function updateCostAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  await run("/admin/operations#costs", "Cost updated.", async (q, s) => {
    const dollars = Number(String(fd.get("monthly") ?? "0").replace(/[$,\s]/g, ""));
    if (!Number.isFinite(dollars) || dollars < 0 || dollars > 100000) throw new Error("Enter a monthly amount in dollars.");
    const status = String(fd.get("status"));
    if (!["not_created", "free_tier", "active", "cancelled"].includes(status)) throw new Error("Choose a status.");
    const r = await q.query(
      `update operating_costs set plan = $2, monthly_cents = $3, status = $4, owner_note = $5, updated_by = $6, updated_at = now()
       where id = $1 returning id`,
      [id, text(fd.get("plan"), 120), Math.round(dollars * 100), status, text(fd.get("note"), 500), s.userId]);
    if (!r.rows.length) throw new Error("Only owners and admins can change costs.");
  });
}
