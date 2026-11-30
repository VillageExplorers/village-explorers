import Link from "next/link";
import { toggleFavoriteAction } from "@/app/portal/resource-actions";
import { COLLECTIONS, resourceHref, SAMPLE_NOTE, type Resource } from "@/lib/resources";

/** Every piece of sample content says so, wherever it appears. */
export const SampleTag = ({ show }: { show: boolean }) =>
  show ? <span className="ve-tag ve-tag--draft" title={SAMPLE_NOTE} data-testid="sample-tag">Sample<span className="ve-sr-only">: {SAMPLE_NOTE}</span></span> : null;

export function FavoriteButton({ r, back }: { r: Pick<Resource, "id" | "favorite" | "title">; back: string }) {
  return (
    <form action={toggleFavoriteAction} className="ve-inline-form">
      <input type="hidden" name="master_id" value={r.id} />
      <input type="hidden" name="on" value={r.favorite ? "0" : "1"} />
      <input type="hidden" name="back" value={back} />
      <button type="submit" className={`ve-fav${r.favorite ? " is-on" : ""}`} aria-pressed={r.favorite} data-testid="favorite">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
        {r.favorite ? "Saved to Try Again" : "Save to Try Again"}
        <span className="ve-sr-only"> ({r.title})</span>
      </button>
    </form>
  );
}

export function ResourceList({ items, empty }: { items: Resource[]; empty: string }) {
  if (!items.length) return <p className="ve-empty">{empty}</p>;
  return (
    <ul className="ve-resource-list">
      {items.map((r) => (
        <li key={r.id}>
          <Link href={resourceHref(r)}>
            <span className="title">{r.title}</span>
            <span className="ve-meta">
              {r.collection ? COLLECTIONS[r.collection].short : r.kind}
              {r.minutes ? ` · ${r.minutes} min` : ""} · ages {r.age_min}–{r.age_max}
            </span>
            {r.summary && <span className="ve-muted summary">{r.summary}</span>}
          </Link>
          <SampleTag show={r.sample} />
        </li>
      ))}
    </ul>
  );
}

/** Shown to a family whose membership doesn't include family resources. */
export function NotIncluded() {
  return (
    <div className="ve-card ve-box" data-testid="resources-not-included">
      <h2>Not part of your membership</h2>
      <p>Family resources come with the age-based activities membership. Your child&apos;s plans, forms, documents and messages are unaffected.</p>
      <p className="ve-meta">Membership options are still being finalized. Ask Bianca and Alex in Messages if you&apos;d like to know more.</p>
    </div>
  );
}
