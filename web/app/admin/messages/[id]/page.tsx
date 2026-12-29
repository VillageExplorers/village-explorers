import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { ThreadView } from "@/components/app/Messages";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { readThread } from "@/lib/comms";
import { closeThreadAction, staffReplyAction } from "../../comms-actions";

export const metadata = { title: "Conversation" };

export default async function AdminThread({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), (q) => readThread(q, s.userId, id));
  if (!d) notFound();
  return (
    <>
      <p className="ve-breadcrumb"><Link href="/admin/messages">Messages</Link> · <Link href={`/admin/families/${d.thread.family_id}`}>{d.thread.family}</Link></p>
      <Flash ok={sp.ok} error={sp.error} />
      <ThreadView thread={d.thread} messages={d.messages} people={d.people} me={s.userId} replyAction={staffReplyAction} canReply />
      <form action={closeThreadAction} style={{ marginTop: "1rem" }}>
        <input type="hidden" name="thread_id" value={id} />
        {d.thread.closed_at && <input type="hidden" name="reopen" value="1" />}
        <Submit className={`ve-linkbtn${d.thread.closed_at ? "" : " ve-linkbtn--danger"}`}>{d.thread.closed_at ? "Reopen this conversation" : "Close this conversation"}</Submit>
      </form>
    </>
  );
}
