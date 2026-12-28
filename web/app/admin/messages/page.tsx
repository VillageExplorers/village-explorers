import { Flash } from "@/components/app/Flash";
import { ThreadList } from "@/components/app/Messages";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { listThreads } from "@/lib/comms";

export const metadata = { title: "Messages" };

/* Conversations for the families you're assigned to. Start a new one from a family's page. */
export default async function AdminMessages({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const threads = await asUser(asSessionUser(s), (q) => listThreads(q, s.userId, { limit: 100 }));
  const read = threads.filter((t) => t.unread === 0);
  const unread = threads.filter((t) => t.unread > 0);
  return (
    <>
      <div className="ve-page-head">
        <div>
          <h1>Messages</h1>
          <p className="ve-muted">Families you&apos;re assigned to. To start a conversation, open the family.</p>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-stack">
        {unread.length > 0 && (
          <section className="ve-stack-sm" aria-labelledby="new-h"><h2 id="new-h">New messages</h2><ThreadList threads={unread} base="/admin/messages" showFamily /></section>
        )}
        {(read.length > 0 || unread.length === 0) && (
          <section className="ve-stack-sm" aria-labelledby="all-h"><h2 id="all-h">{unread.length > 0 ? "Earlier conversations" : "All conversations"}</h2><ThreadList threads={read} base="/admin/messages" showFamily /></section>
        )}
      </div>
    </>
  );
}
