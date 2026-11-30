import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { ThreadView } from "@/components/app/Messages";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { readThread } from "@/lib/comms";
import { replyAction } from "@/app/portal/actions";

export const metadata = { title: "Conversation" };

export default async function Thread({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireFamilySession();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), (q) => readThread(q, s.userId, id));
  if (!d) notFound(); // not visible and not existing look the same
  return (
    <>
      <p className="ve-breadcrumb"><Link href="/portal/messages">Messages</Link></p>
      <Flash ok={sp.ok} error={sp.error} />
      <ThreadView thread={d.thread} messages={d.messages} people={d.people} me={s.userId} replyAction={replyAction} canReply />
    </>
  );
}
