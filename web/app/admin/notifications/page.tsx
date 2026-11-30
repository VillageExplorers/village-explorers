import { Flash } from "@/components/app/Flash";
import { NotificationList } from "@/components/app/NotificationList";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { listNotifications } from "@/lib/notifications";
import { staffMarkReadAction } from "../resource-actions";

export const metadata = { title: "Notifications" };

export default async function StaffNotifications({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const items = await asUser(asSessionUser(s), (q) => listNotifications(q, 80));
  return (
    <>
      <div className="ve-page-head">
        <div><p className="ve-eyebrow">For you</p><h1>Notifications</h1>
          <p className="ve-muted">Inquiries, forms to review, check-ins, messages, support requests and security alerts. Choose which in Account.</p></div>
        {items.some((n) => !n.read_at) && <form action={staffMarkReadAction}><button className="ve-btn ve-btn--secondary ve-btn--small" type="submit">Mark all as read</button></form>}
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div style={{ maxWidth: "48rem" }}><NotificationList items={items} action={staffMarkReadAction} /></div>
    </>
  );
}
