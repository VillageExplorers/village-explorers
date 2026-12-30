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
import { readFileBytes } from "@/lib/storage";
import { storeFiles, takeUpload, takeUploads } from "@/lib/uploads";
import { CannotRead, makeFillable, type Fillable } from "@/lib/fillable";
import { fieldKey, hasOptions, isStatic, MAX_FIELDS, MAX_OPTIONS } from "@/lib/formFields";
import { safeBack } from "@/lib/server/run";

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
const FIELD_TYPES: FormField["type"][] = ["text", "long_text", "yes_no", "date", "choice", "checks", "file", "heading", "note"];

/** The builder posts rows label_N / type_N / required_N / options_N; blank labels are skipped. */
function fieldsFrom(fd: FormData): FormField[] {
  const out: FormField[] = [];
  const used = new Set<string>();
  for (let i = 0; i < MAX_FIELDS + 20; i++) {
    const type = String(fd.get(`type_${i}`) ?? "text") as FormField["type"];
    const label = text(fd.get(`label_${i}`), type === "note" ? 2000 : 200);
    if (!label) continue;
    if (!FIELD_TYPES.includes(type)) throw new Error(`Unknown question type for "${label}".`);
    const f: FormField = { key: fieldKey(label, used, text(fd.get(`key_${i}`), 40)), label, type };
    if (hasOptions(type)) {
      f.options = [...new Set(String(fd.get(`options_${i}`) ?? "").split(/\r?\n/).map((o) => o.trim().slice(0, 200)).filter(Boolean))];
      if (!f.options.length) throw new Error(`Add the choices for "${label}", one on each line.`);
      if (f.options.length > MAX_OPTIONS) throw new Error(`"${label}" has too many choices. Use up to ${MAX_OPTIONS}.`);
    }
    // Pick-any questions and written text are never required: ticking nothing is an answer.
    f.required = !isStatic(type) && type !== "checks" && fd.get(`required_${i}`) === "on";
    out.push(f);
  }
  if (!out.some((f) => !isStatic(f.type))) throw new Error("Add at least one question.");
  if (out.length > MAX_FIELDS) throw new Error(`A form can hold up to ${MAX_FIELDS} entries. Split this one in two.`);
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
  // From the Documents page, one list chooses the family and, if wanted, the child: "familyId:childId".
  const [forFamily, forChild] = String(fd.get("for") ?? "").split(":");
  const back = safeBack(fd.get("back"), "/admin", "");
  if (back && !UUID.test(forFamily)) redirect(withMsg(back, "error", "Choose which family this is for."));
  const fam = back ? forFamily : uuid(fd.get("family_id"));
  const dest = back || `/admin/families/${fam}`;
  await run(dest, "Uploaded.", async (q, s) => {
    const kind = String(fd.get("kind"));
    if (!["learning_packet", "consent_form", "family_document"].includes(kind)) throw new Error("Choose a document type.");
    let child = optUuid(back ? forChild ?? null : fd.get("child_id"));
    // "childId:userId": share with one caregiver of that child.
    const [swChild, swUser] = String(fd.get("shared_with") ?? "").split(":");
    const sharedWith = optUuid(swUser ?? null);
    if (sharedWith) {
      if (child && child !== swChild) throw new Error("That caregiver looks after a different child. Choose the same child in For.");
      child = optUuid(swChild);
      const ok = await q.query("select 1 from child_caregivers where child_id = $1 and user_id = $2 and status = 'active'", [child, sharedWith]);
      if (!ok.rows.length) throw new Error("That caregiver no longer has access to this child.");
    }
    if (child && !(await q.query("select 1 from children where id = $1 and family_id = $2", [child, fam])).rows.length) throw new Error("Choose a child in this family.");
    const files = await takeUploads(q, fd, "file");
    if (!files.length) throw new Error("Choose a file.");
    const stored = [];
    for (const f of files) {
      const id = randomUUID();
      const path = `${fam}/${child ?? "family"}/${id}.${f.ext}`;
      await q.query(
        `insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, share_with_caregivers, shared_with_user)
         values ($1, $2, $3, $4::document_kind, $5, $6, $7, $8, $9, $10)`,
        [id, fam, child, kind, path, f.name, f.type, s.userId, !sharedWith && fd.get("share") === "caregivers", sharedWith]);
      stored.push({ path, bytes: f.bytes });
    }
    await storeFiles(stored);
  });
}

// ---------- Fillable versions of documents ----------
async function saveFillable(q: Queryable, s: Session, r: Fillable, source: string | null) {
  const id = randomUUID();
  await q.query(
    `insert into form_templates (id, title, scope, fields, requires_signature, created_by, source_filename)
     values ($1, $2, 'family', $3::jsonb, $4, $5, $6)`, [id, r.title, JSON.stringify(r.fields), r.signature, s.userId, source]);
  const found = `Fillable draft ready: ${r.questions || 1} question${(r.questions || 1) === 1 ? "" : "s"}.`;
  return withMsg(`/admin/forms/templates/${id}`, "ok", `${found} ${r.cut ? "The document was too long to copy in full. " : ""}Check it against the original, then publish.`);
}

/** The same steps for both ways in: read, rebuild, save a draft, open it. Problems return to where the person was. */
async function convert(s: Session, back: string, get: (q: Queryable, s: Session) => Promise<{ r: Fillable; source: string | null }>): Promise<never> {
  let dest: string;
  try {
    if (s.staffRole !== "owner" && s.staffRole !== "admin") throw new Error("Only owners and admins can make forms.");
    dest = await asUser(asSessionUser(s), async (q) => { const { r, source } = await get(q, s); return saveFillable(q, s, r, source); });
  } catch (e) {
    redirect(withMsg(back, "error", e instanceof CannotRead ? e.message : friendly(e)));
  }
  revalidatePath("/admin", "layout");
  redirect(dest);
}

export async function formFromUploadAction(fd: FormData) {
  await convert(await requireStaff(), "/admin/forms/from-document", async (q) => {
    const f = await takeUpload(q, fd, "file");
    if (!f) throw new Error("Choose a file.");
    return { r: await makeFillable(f), source: f.name };
  });
}

/** Make a fillable version of a file that's already here. The original stays as it is. */
export async function formFromFileAction(fd: FormData) {
  const id = uuid(fd.get("id"));
  const library = fd.get("source") === "library";
  await convert(await requireStaff(), safeBack(fd.get("back"), "/admin", "/admin/documents"), async (q) => {
    // Row-level security decides whether this person may open the file at all.
    const f = (await q.query<{ storage_path: string; filename: string }>(
      `select storage_path, filename from ${library ? "library_files" : "documents"} where id = $1`, [id])).rows[0];
    if (!f) throw new Error("That file is no longer here.");
    if (!library) await q.query("select log_document_access($1)", [id]);
    const file = { bytes: await readFileBytes(f.storage_path), name: f.filename, ext: f.storage_path.split(".").pop()! };
    if (library) return { r: await makeFillable(file), source: f.filename };
    // A form belongs to the whole team, a family's document doesn't: copy only its questions, never its text or name.
    return { r: { ...(await makeFillable(file, { notes: false })), title: "New form from a document" }, source: null };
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
