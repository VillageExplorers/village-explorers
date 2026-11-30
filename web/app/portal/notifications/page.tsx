import Link from "next/link";
import { Flash } from "@/components/app/Flash";
import { NotificationList } from "@/components/app/NotificationList";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { listNotifications } from "@/lib/notifications";
import { markNotificationsReadAction } from "@/app/portal/resource-actions";

export const metadata = { title: "Notifications" };

export default async function Notifications({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireFamilySession();
  const items = await asUser(asSessionUser(s), (q) => listNotifications(q));
  const unread = items.filter((n) => !n.read_at).length;
  return (
    <div className="ve-stack" style={{ maxWidth: "46rem" }}>
      <div className="ve-page-head">
        <div><h1>Notifications</h1><p className="ve-muted">You choose which ones you get in <Link className="ve-textlink" href="/portal/account#notifications">Account</Link>.</p></div>
        {unread > 0 && <form action={markNotificationsReadAction}><button className="ve-btn ve-btn--secondary ve-btn--small" type="submit">Mark all as read</button></form>}
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <NotificationList items={items} action={markNotificationsReadAction} />
    </div>
  );
}
