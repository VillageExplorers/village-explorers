import Link from "next/link";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { myChildren } from "@/lib/family";
import { COLLECTIONS, resourcesAllowed, type Collection } from "@/lib/resources";
import { unreadNotifications } from "@/lib/notifications";

export const metadata = { title: "More" };

const ORDER: Collection[] = ["on_the_go", "coloring", "adapted", "picky_eater", "training"];

/* The mockup's "More" menu: resources, the child's tracker and highlights,
   notifications, account and help. */
export default async function More() {
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => ({
    allowed: await resourcesAllowed(q),
    kids: await myChildren(q, s.userId),
    unread: await unreadNotifications(q),
  }));
  return (
    <div className="ve-stack">
      <div className="ve-page-head"><div><p className="ve-eyebrow">Family portal</p><h1>More</h1></div></div>

      <section aria-labelledby="res-h" className="ve-stack-sm">
        <h2 id="res-h" className="ve-h3" style={{ margin: 0 }}>Family resources</h2>
        <ul className="ve-tiles">
          <li><Link href="/portal/table"><strong>Around the Table</strong><span>Conversation cards and quick games</span></Link></li>
          {ORDER.map((c) => (
            <li key={c}><Link href={`/portal/resources/${COLLECTIONS[c].slug}`}><strong>{COLLECTIONS[c].title}</strong><span>{COLLECTIONS[c].intro}</span></Link></li>
          ))}
          <li><Link href="/portal/favorites"><strong>Try Again</strong><span>Activities, topics and games you saved</span></Link></li>
        </ul>
        {!d.allowed && <p className="ve-meta">Family resources aren&apos;t part of your current membership. Your records are unaffected.</p>}
      </section>

      {d.kids.length > 0 && (
        <section aria-labelledby="kids-h" className="ve-stack-sm">
          <h2 id="kids-h" className="ve-h3" style={{ margin: 0 }}>For each child</h2>
          <ul className="ve-tiles">
            {d.kids.map((k) => (
              <li key={k.id}>
                <Link href={`/portal/children/${k.id}/highlights`}><strong>{k.first_name}&apos;s Highlights</strong><span>Photos, small wins and funny quotes</span></Link>
              </li>
            ))}
            {d.kids.map((k) => (
              <li key={`t${k.id}`}>
                <Link href={`/portal/children/${k.id}/tracker`}><strong>{k.first_name}&apos;s learning tracker</strong><span>What they tried and how they joined in</span></Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="acct-h" className="ve-stack-sm">
        <h2 id="acct-h" className="ve-h3" style={{ margin: 0 }}>You</h2>
        <ul className="ve-tiles">
          <li><Link href="/portal/notifications"><strong>Notifications{d.unread ? ` (${d.unread})` : ""}</strong><span>Plans, messages, forms and reminders</span></Link></li>
          <li><Link href="/portal/account"><strong>Account</strong><span>Your name, membership, notifications and privacy</span></Link></li>
          <li><Link href="/portal/support"><strong>Technical help</strong><span>Trouble signing in or something not working</span></Link></li>
        </ul>
      </section>
    </div>
  );
}
