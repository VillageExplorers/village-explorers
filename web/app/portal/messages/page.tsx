import Link from "next/link";
import { Flash } from "@/components/app/Flash";
import { ThreadList } from "@/components/app/Messages";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { listThreads } from "@/lib/comms";

export const metadata = { title: "Messages" };

/* Conversations with the Village Explorers team. The database decides which
   threads exist for this adult; a revoked caregiver sees none. */
export default async function Messages({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireFamilySession();
  const threads = await asUser(asSessionUser(s), (q) => listThreads(q, s.userId));
  return (
    <div className="ve-stack">
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Messages</p>
          <h1>Talk with the team</h1>
          <p className="ve-muted">Questions, ideas and updates. Bianca and Alex usually reply within a day.</p>
        </div>
        <Link className="ve-btn" href="/portal/messages/new">New message</Link>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <ThreadList threads={threads} base="/portal/messages" />
    </div>
  );
}
