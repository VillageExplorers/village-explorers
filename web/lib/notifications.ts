/*
  Notification center. The database writes every notification (triggers on
  plans, messages, forms, check-ins, inquiries and more) and decides who can
  read it: a notification about a child disappears for someone who loses
  access to that child. Email is prepared but held; see lib/notifyEmail.ts.
*/
import type { Queryable } from "@/lib/db/withUser";

export const KINDS: Record<string, { label: string; help: string; families: boolean; staff: boolean }> = {
  plan: { label: "Published learning plans", help: "A new week is ready for a child.", families: true, staff: false },
  upcoming: { label: "Upcoming activities", help: "The day before a scheduled activity.", families: true, staff: false },
  message: { label: "New messages", help: "A reply or a new conversation you can read.", families: true, staff: true },
  form: { label: "Assigned forms and documents", help: "A form for you or your family to fill in.", families: true, staff: false },
  revision: { label: "Revision requests", help: "The team asked for a change to a form you sent.", families: true, staff: false },
  checkin: { label: "Weekly check-ins", help: "A Friday reminder to share how the week went.", families: true, staff: false },
  invitation: { label: "Enrollment invitations", help: "You're invited to join a family or a child's circle.", families: true, staff: true },
  billing: { label: "Membership and billing", help: "Payments and renewals (test mode only for now).", families: true, staff: false },
  admin: { label: "Actions needing attention", help: "Inquiries, forms to review, check-ins, support requests and security alerts.", families: false, staff: true },
};

export type Notification = { id: string; kind: string; title: string; body: string; href: string | null; created_at: string; read_at: string | null };

export async function listNotifications(q: Queryable, limit = 50): Promise<Notification[]> {
  return (await q.query<Notification>(
    `select id, kind, title, body, href, created_at::text, read_at::text from notifications
     where user_id = auth.uid() order by read_at is not null, created_at desc limit $1`, [limit])).rows;
}

export async function unreadNotifications(q: Queryable): Promise<number> {
  return Number((await q.query<{ n: string }>(
    "select count(*) n from notifications where user_id = auth.uid() and read_at is null")).rows[0].n);
}

export type Preference = { kind: string; in_app: boolean; email: boolean };

export async function preferences(q: Queryable, audience: "families" | "staff"): Promise<Preference[]> {
  const saved = new Map((await q.query<Preference>(
    "select kind, in_app, email from notification_preferences where user_id = auth.uid()")).rows.map((p) => [p.kind, p]));
  return Object.entries(KINDS).filter(([, k]) => k[audience]).map(([kind]) => saved.get(kind) ?? { kind, in_app: true, email: false });
}

/** "3 minutes ago" style, coarse on purpose. */
export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}
