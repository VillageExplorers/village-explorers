import type { Metadata } from "next";
import Link from "next/link";
import { AdminNav } from "@/components/app/Navs";
import { requireStaff } from "@/lib/auth/session";
import { signOutAction } from "@/app/(public)/sign-in/actions";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · Village Explorers" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/* Admin portal boundary: a staff account with a completed MFA sign-in.
   Each page and action checks again, and the database checks assignments. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  return (
    <div className="ve-admin">
      <a href="#main" className="ve-skip">Skip to content</a>
      <aside className="ve-admin-side">
        <div className="ve-admin-brand">
          <Link href="/admin" aria-label="Village Explorers admin home">
            <img src="/brand/ve-horizontal-reversed.svg" alt="" width={302} height={64} />
          </Link>
          <span>Team</span>
        </div>
        <AdminNav admin={s.staffRole === "owner" || s.staffRole === "admin"} />
        <div className="ve-admin-who">
          <span>Signed in as <strong>{s.displayName ?? s.email}</strong> ({s.staffRole})</span>
          <form action={signOutAction}><button type="submit" className="ve-linkbtn">Sign out</button></form>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="ve-admin-main">{children}</main>
    </div>
  );
}
