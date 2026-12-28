import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminNav, DeptBar } from "@/components/admin/AdminNav";
import { Smooth } from "@/components/admin/Smooth";
import { Bell } from "@/components/app/Navs";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { unreadTotal } from "@/lib/comms";
import { unreadNotifications } from "@/lib/notifications";
import { Submit } from "@/components/app/Submit";
import { signOutAction } from "@/app/(public)/sign-in/actions";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · Village Explorers" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/* Admin portal boundary: a staff account with a completed MFA sign-in.
   Each page and action checks again, and the database checks assignments. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  const { unread, notes, technical } = await asUser(asSessionUser(s), async (q) => ({
    unread: await unreadTotal(q, s.userId),
    notes: await unreadNotifications(q),
    technical: (await q.query<{ t: boolean }>("select is_technical() t")).rows[0]?.t ?? false,
  }));
  const viewer = { admin: s.staffRole === "owner" || s.staffRole === "admin", owner: s.staffRole === "owner", technical };
  const role = technical && !viewer.admin ? "technical" : s.staffRole;
  return (
    <div className="ve-admin">
      <a href="#main" className="ve-skip">Skip to content</a>
      <Suspense fallback={null}><Smooth /></Suspense>
      <aside className="ve-admin-side">
        <div className="ve-admin-brand">
          <Link href="/admin" aria-label="Village Explorers admin home">
            <img src="/brand/ve-horizontal-reversed.svg" alt="" width={302} height={64} />
          </Link>
          <Bell href="/admin/notifications" n={notes} />
        </div>
        <AdminNav viewer={viewer} unread={unread} />
        <div className="ve-admin-who">
          <Link href="/admin/account"><strong>{s.displayName ?? s.email}</strong><span>{role}</span></Link>
          <form action={signOutAction}><Submit className="ve-linkbtn">Sign out</Submit></form>
        </div>
      </aside>
      <div className="ve-admin-body">
        <DeptBar viewer={viewer} unread={unread} />
        <main id="main" tabIndex={-1} className="ve-admin-main">{children}</main>
      </div>
    </div>
  );
}
