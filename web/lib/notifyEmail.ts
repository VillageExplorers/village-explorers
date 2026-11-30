/*
  Transactional email for notifications: prepared, not switched on.

  When someone turns on email for a kind of notification, the database queues
  a row in notification_emails with status "held". Nothing sends it. Sending
  needs ALL of:
    - NOTIFICATION_EMAIL=enabled (set only once Bianca and Alex approve),
    - a configured provider key (RESEND_API_KEY),
    - a non-production environment until production email is reviewed.
  Until then deliverHeldEmails() reports what it would send and sends nothing.
*/
import type { Queryable } from "@/lib/db/withUser";

export type EmailReadiness = { enabled: boolean; reason: string };

export function emailReadiness(env: NodeJS.ProcessEnv = process.env): EmailReadiness {
  if (env.NOTIFICATION_EMAIL !== "enabled") return { enabled: false, reason: "Notification email is switched off (NOTIFICATION_EMAIL is not \"enabled\")." };
  if (!env.RESEND_API_KEY) return { enabled: false, reason: "No email provider key is configured." };
  return { enabled: false, reason: "Sending is not implemented until the email provider and wording are approved." };
}

/** Server only (service connection). Never sends today; returns the held count. */
export async function deliverHeldEmails(service: Queryable): Promise<{ held: number; sent: number; reason: string }> {
  const r = emailReadiness();
  const held = Number((await service.query<{ n: string }>("select count(*) n from notification_emails where status = 'held'")).rows[0].n);
  return { held, sent: 0, reason: r.reason };
}
