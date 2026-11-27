import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { devMailbox } from "@/lib/auth/service";

export const metadata: Metadata = { title: "Development mailbox", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/* Local development only: emails to fictional test accounts land here instead
   of being sent. Returns 404 in any production build. */
export default async function DevMail() {
  if (process.env.NODE_ENV === "production") notFound();
  const mail = await devMailbox(40);
  return (
    <main className="ve-container ve-devmail">
      <p className="ve-eyebrow">Local development only</p>
      <h1 className="ve-h2">Development mailbox</h1>
      <p className="ve-muted">Emails to fictional test accounts. Nothing here is sent anywhere.</p>
      {mail.length === 0 && <p>No messages yet.</p>}
      <ol className="ve-mail-list">
        {mail.map((m) => (
          <li key={m.id} className="ve-panel" data-to={m.to_email}>
            <p><strong>To:</strong> {m.to_email} · <span className="ve-muted">{new Date(m.created_at).toLocaleString("en-US")}</span></p>
            <p><strong>{m.subject}</strong></p>
            <pre>{m.body}</pre>
          </li>
        ))}
      </ol>
    </main>
  );
}
