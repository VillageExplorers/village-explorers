/*
  Outgoing email. Locally every message lands in the development mailbox
  (/dev/mail) and nothing leaves the machine. With VE_EMAIL_MODE=resend and a
  Resend API key, messages are sent through Resend instead.
*/
import type { Queryable } from "@/lib/db/withUser";
import { devMailboxEnabled } from "@/lib/server/env";

export type Email = { to: string; subject: string; body: string };

export async function sendEmail(q: Queryable, msg: Email): Promise<void> {
  if (process.env.VE_EMAIL_MODE === "resend") {
    const key = process.env.RESEND_API_KEY;
    const from = process.env.VE_EMAIL_FROM;
    // Fictional accounts use the reserved .invalid domain; a bounce would hurt our sending reputation.
    if (/\.invalid$/i.test(msg.to)) return;
    if (!key || !from) throw new Error("Resend is selected but RESEND_API_KEY or VE_EMAIL_FROM is missing.");
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.body }),
    });
    if (!res.ok) throw new Error(`Email provider refused the message (${res.status}).`);
    return;
  }
  if (!devMailboxEnabled()) {
    // Never store codes nobody should read. Health and support shows this as a problem.
    console.error("Email is not configured for this deployment (VE_EMAIL_MODE=resend); a message was not sent.");
    return;
  }
  await q.query("insert into ve_auth.email_outbox (to_email, subject, body) values ($1, $2, $3)", [msg.to, msg.subject, msg.body]);
}
