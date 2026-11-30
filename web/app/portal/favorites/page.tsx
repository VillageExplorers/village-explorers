import Link from "next/link";
import { Flash } from "@/components/app/Flash";
import { FavoriteButton, SampleTag } from "@/components/app/Resources";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { COLLECTIONS, favorites, resourceHref } from "@/lib/resources";

export const metadata = { title: "Try Again" };

/* Favorites follow the adult, so they're the same in every household. */
export default async function TryAgain({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireFamilySession();
  const items = await asUser(asSessionUser(s), (q) => favorites(q));
  return (
    <div className="ve-stack" style={{ maxWidth: "46rem" }}>
      <p className="ve-breadcrumb"><Link href="/portal/more">More</Link></p>
      <div className="ve-page-head"><div><h1>Try Again</h1><p className="ve-muted">Activities, topics and games you saved. They follow you to every household you care for children in.</p></div></div>
      <Flash ok={sp.ok} error={sp.error} />
      {items.length === 0 ? (
        <p className="ve-empty">Nothing saved yet. Tap &ldquo;Save to Try Again&rdquo; on an activity, card or idea you&apos;d like to come back to.</p>
      ) : (
        <ul className="ve-resource-list" data-testid="favorites">
          {items.map((r) => (
            <li key={r.id}>
              <Link href={resourceHref(r)}>
                <span className="title">{r.title}</span>
                <span className="ve-meta">{r.collection ? COLLECTIONS[r.collection].title : "Learning library"}</span>
              </Link>
              <SampleTag show={r.sample} />
              <FavoriteButton r={r} back="/portal/favorites" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
