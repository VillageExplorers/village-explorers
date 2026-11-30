import type { Metadata } from "next";
import Link from "next/link";
import { FamilyNav } from "@/components/app/Navs";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { myChildren } from "@/lib/family";
import { unreadTotal } from "@/lib/comms";

export const metadata: Metadata = { title: { default: "Family Portal", template: "%s · Village Explorers" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/* Family portal boundary: any signed-in parent, guardian or caregiver.
   What they see inside is decided per child by the database. */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const s = await requireFamilySession();
  const { kids, unread } = await asUser(asSessionUser(s), async (q) => ({
    kids: await myChildren(q, s.userId),
    unread: await unreadTotal(q, s.userId),
  }));
  return (
    <div className="ve-family">
      <a href="#main" className="ve-skip">Skip to content</a>
      <header className="ve-family-bar">
        <div className="ve-container ve-family-bar-inner">
          <Link href="/portal" aria-label="Village Explorers family home">
            <img src="/brand/ve-horizontal-color.svg" alt="" width={302} height={64} />
          </Link>
          <FamilyNav defaultChildId={kids[0]?.id ?? null} unread={unread} />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="ve-container ve-family-main">{children}</main>
    </div>
  );
}
