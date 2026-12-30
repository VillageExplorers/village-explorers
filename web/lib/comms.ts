/*
  Messages and Forms & Documents: shared reads and the notification step.
  Reads run under row-level security (pass the asUser() queryable); the
  notification runs after the message has committed, as the server.
*/
import { isStatic, type FormField } from "@/lib/formFields";
import type { Queryable } from "@/lib/db/withUser";
import { serviceDb } from "@/lib/db/server";
import { sendEmail } from "@/lib/email";
import { appOrigin } from "@/lib/server/env";

export type ThreadRow = {
  id: string; subject: string; audience: "circle" | "private" | "admins"; family_id: string; family: string; child_id: string | null;
  child: string | null; last_message_at: string; unread: number; starter: string; closed_at: string | null; last_author: string | null;
};

/** Threads this person can see, newest activity first, with an unread count. */
export async function listThreads(q: Queryable, userId: string, opts: { familyId?: string; limit?: number } = {}) {
  return (
    await q.query<ThreadRow>(
      `select t.id, t.subject, t.audience, t.family_id, f.name family, t.child_id, c.first_name child,
              t.last_message_at::text, t.closed_at::text, p.display_name starter,
              (select count(*)::int from messages m where m.thread_id = t.id and m.author_id <> $1
                 and m.created_at > coalesce((select last_read_at from message_reads r where r.thread_id = t.id and r.user_id = $1), '-infinity')) unread,
              (select ap.display_name from messages m join profiles ap on ap.id = m.author_id
                 where m.thread_id = t.id order by m.created_at desc limit 1) last_author
       from message_threads t
       join families f on f.id = t.family_id
       left join children c on c.id = t.child_id
       left join profiles p on p.id = t.created_by
       where ($2::uuid is null or t.family_id = $2)
       order by t.last_message_at desc limit $3`,
      [userId, opts.familyId ?? null, opts.limit ?? 50],
    )
  ).rows;
}

export type MessageRow = { id: string; author_id: string; author: string | null; staff: boolean; body: string; created_at: string };

export async function readThread(q: Queryable, userId: string, threadId: string) {
  const thread = (await q.query<ThreadRow>(
    `select t.id, t.subject, t.audience, t.family_id, f.name family, t.child_id, c.first_name child, t.last_message_at::text,
            t.closed_at::text, p.display_name starter, 0 unread, null last_author
     from message_threads t join families f on f.id = t.family_id left join children c on c.id = t.child_id
     left join profiles p on p.id = t.created_by where t.id = $1`, [threadId])).rows[0];
  if (!thread) return null;
  const messages = (await q.query<MessageRow>(
    `select m.id, m.author_id, coalesce(p.display_name, 'Former member') author,
            exists (select 1 from staff_members s where s.user_id = m.author_id) staff, m.body, m.created_at::text
     from messages m left join profiles p on p.id = m.author_id where m.thread_id = $1 order by m.created_at`, [threadId])).rows;
  const people = (await q.query<Person>("select name, role, is_me from thread_people($1)", [threadId])).rows;
  await q.query(
    `insert into message_reads (thread_id, user_id, last_read_at) values ($1, $2, now())
     on conflict (thread_id, user_id) do update set last_read_at = now()`, [threadId, userId]);
  return { thread, messages, people };
}

export type Person = { name: string; role: string; is_me: boolean };

/** Messages from others this person hasn't opened yet, across every thread they can see. */
export async function unreadTotal(q: Queryable, userId: string): Promise<number> {
  return (
    await q.query<{ n: number }>(
      `select count(*)::int n from messages m join message_threads t on t.id = m.thread_id
       where m.author_id <> $1 and t.closed_at is null
         and m.created_at > coalesce((select last_read_at from message_reads r where r.thread_id = t.id and r.user_id = $1), '-infinity')`,
      [userId])
  ).rows[0].n;
}

export const AUDIENCE: Record<string, { label: string; short: string; help: string }> = {
  circle: { label: "Everyone caring for this child", short: "Everyone caring", help: "Guardians, caregivers allowed to message the team, and the Village Explorers team." },
  private: { label: "Guardians and the team only", short: "Guardians and team", help: "You, the child's parents or guardians, and the Village Explorers team. Other caregivers won't see it." },
  admins: { label: "Owners and admins only", short: "Owners and admins only", help: "Only you and the Village Explorers owners and admins. Other guardians, caregivers and educators won't see it." },
};

/**
 * Tell everyone else who can see the thread that there's a new message.
 * The email never contains the message itself: people sign in to read it.
 * Runs after the message commits (never inside an asUser transaction).
 */
export async function notifyNewMessage(threadId: string, authorId: string, authorName: string) {
  const svc = await serviceDb();
  const { rows } = await svc.query<{ email: string }>("select email from message_recipients($1, $2)", [threadId, authorId]);
  for (const r of rows) {
    const staff = r.email.includes("villageexplorers");
    await sendEmail(svc, {
      to: r.email,
      subject: "New message on Village Explorers",
      body: [
        `${authorName} sent a new message.`,
        "",
        `Sign in to read it: ${appOrigin()}${staff ? "/admin/messages" : "/portal/messages"}/${threadId}`,
        "",
        "For privacy, messages are never included in email.",
      ].join("\n"),
    });
  }
}

// ---------- Forms ----------
export type { FormField } from "@/lib/formFields";

export type FormRequestRow = {
  id: string; title: string; description: string; family_id: string; family: string; child_id: string | null; child: string | null;
  fields: FormField[]; requires_signature: boolean; status: string; due_on: string | null; requested_at: string;
  review_note: string | null; reviewed_at: string | null; assignee_id: string | null; assignee: string | null;
};

export const FORM_STATUS: Record<string, string> = {
  open: "Not started",
  draft: "Draft saved",
  returned: "Revision required",
  submitted: "Submitted, waiting for review",
  accepted: "Accepted",
  cancelled: "No longer needed",
};
export const STAFF_FORM_STATUS: Record<string, string> = {
  open: "Not started",
  draft: "Family is filling it in",
  returned: "Revision required",
  submitted: "Ready to review",
  accepted: "Accepted",
  cancelled: "Cancelled",
};

export async function listFormRequests(q: Queryable, opts: { familyId?: string; status?: string[] } = {}) {
  return (
    await q.query<FormRequestRow>(
      `select r.id, r.title, r.description, r.family_id, f.name family, r.child_id, c.first_name child, r.fields,
              r.requires_signature, r.status, r.due_on::text, r.requested_at::text, r.review_note, r.reviewed_at::text,
              r.assignee_id, ap.display_name assignee
       from form_requests r join families f on f.id = r.family_id left join children c on c.id = r.child_id
       left join profiles ap on ap.id = r.assignee_id
       where ($1::uuid is null or r.family_id = $1) and ($2::text[] is null or r.status = any($2))
       order by case r.status when 'returned' then 0 when 'draft' then 1 when 'open' then 2 when 'submitted' then 3 else 4 end, r.requested_at desc`,
      [opts.familyId ?? null, opts.status ?? null],
    )
  ).rows;
}

export async function latestResponse(q: Queryable, requestId: string) {
  return (
    await q.query<{ answers: Record<string, string>; signed_name: string | null; submitted_at: string; by: string | null }>(
      `select f.answers, f.signed_name, f.submitted_at::text, p.display_name by
       from form_responses f left join profiles p on p.id = f.submitted_by
       where f.request_id = $1 order by f.submitted_at desc limit 1`, [requestId])
  ).rows[0] ?? null;
}

/** The saved draft for a form (only people who may answer it can read it). */
export async function formDraft(q: Queryable, requestId: string) {
  return (
    await q.query<{ answers: Record<string, string>; saved_at: string; by: string | null }>(
      `select d.answers, d.saved_at::text, p.display_name by from form_drafts d left join profiles p on p.id = d.saved_by
       where d.request_id = $1`, [requestId])
  ).rows[0] ?? null;
}

/** Files attached to a form, by id, for showing file answers. */
export async function formFiles(q: Queryable, requestId: string): Promise<Record<string, string>> {
  const rows = (await q.query<{ id: string; filename: string }>(
    "select id, filename from documents where form_request_id = $1", [requestId])).rows;
  return Object.fromEntries(rows.map((r) => [r.id, r.filename]));
}

/** Read the answers a form's fields expect from a submitted HTML form. File questions carry the attached file's id. */
export function answersFrom(fd: FormData, fields: FormField[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    if (isStatic(f.type)) continue;
    const v = f.type === "checks"
      ? fd.getAll(`f_${f.key}`).map(String).join("\n")
      : String(fd.get(f.type === "file" ? `f_${f.key}_doc` : `f_${f.key}`) ?? "").trim().slice(0, 5000);
    if (v) out[f.key] = v;
  }
  return out;
}

export type DocumentRow = {
  id: string; kind: string; filename: string; child: string | null; family: string; created_at: string;
  share_with_caregivers: boolean; uploaded_by: string | null; shared_with: string | null; form: string | null;
};

export const DOC_KIND: Record<string, string> = {
  learning_packet: "Learning packet",
  consent_form: "Consent form",
  family_document: "Family document",
  photo: "Photo",
};

/** Documents (not photos) this person can see. */
export async function listDocuments(q: Queryable, opts: { familyId?: string } = {}) {
  return (
    await q.query<DocumentRow>(
      `select d.id, d.kind, d.filename, c.first_name child, f.name family, d.created_at::text, d.share_with_caregivers,
              p.display_name uploaded_by, sw.display_name shared_with, fr.title form
       from documents d join families f on f.id = d.family_id left join children c on c.id = d.child_id
       left join profiles p on p.id = d.uploaded_by left join profiles sw on sw.id = d.shared_with_user
       left join form_requests fr on fr.id = d.form_request_id
       where d.kind <> 'photo' and ($1::uuid is null or d.family_id = $1) order by d.created_at desc`,
      [opts.familyId ?? null],
    )
  ).rows;
}
