import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { SECTION_KEYS, SECTIONS } from "@/lib/site/sections";
import { startPreviewAction } from "./actions";

export const metadata = { title: "Website" };

type Row = { key: string; draft: boolean; draft_by: string | null; draft_at: string | null; published_by: string | null; published_at: string | null };
const when = (d: string | Date) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" }).format(new Date(d));

export default async function WebsitePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (!(s.staffRole === "owner" || s.staffRole === "admin")) notFound();
  const rows = await asUser(asSessionUser(s), async (q) => (await q.query<Row>(
    `select w.key, w.draft is not null draft, d.display_name draft_by, w.draft_at, p.display_name published_by, w.published_at
     from site_sections w left join profiles d on d.id = w.draft_by left join profiles p on p.id = w.published_by`)).rows);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const drafts = rows.filter((r) => r.draft).length;

  return (
    <>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Website</p>
          <h1>Edit the website</h1>
          <p className="ve-muted">Choose a section, change the words, then preview and publish. Nothing changes for visitors until you publish.</p>
        </div>
        <div className="ve-actions">
          <a className="ve-btn ve-btn--secondary" href="/" target="_blank" rel="noopener">View website<span className="ve-sr-only"> (opens a new tab)</span></a>
          {drafts > 0 && <form action={startPreviewAction}><button className="ve-btn" type="submit">Preview {drafts === 1 ? "the draft" : `all ${drafts} drafts`}</button></form>}
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <ul className="ve-resource-list" data-testid="website-sections">
        {SECTION_KEYS.map((k) => {
          const r = byKey.get(k);
          return (
            <li key={k}>
              <Link href={`/admin/website/${k}`}>
                <span className="title">{SECTIONS[k].title}</span>
                <span className="summary ve-muted">{SECTIONS[k].about}</span>
              </Link>
              <span className="ve-meta">
                {r?.published_at ? `Published ${when(r.published_at)}${r.published_by ? ` by ${r.published_by}` : ""}` : "Original wording"}
              </span>
              {r?.draft && <span className="ve-tag ve-tag--draft">Draft{r.draft_by ? ` by ${r.draft_by}` : ""}</span>}
            </li>
          );
        })}
      </ul>
      <div className="ve-grid" style={{ marginTop: "1.5rem" }}>
        <section className="ve-card ve-box" aria-labelledby="res-h">
          <h2 id="res-h">Resources for families</h2>
          <p>Around the Table cards, coloring sheets and the other resources members see have their own page, with the same draft, preview and publish steps.</p>
          <p><Link className="ve-textlink" href="/admin/resources">Open Family resources</Link></p>
        </section>
        <section className="ve-card ve-box" aria-labelledby="lock-h">
          <h2 id="lock-h">What stays the same</h2>
          <p>The logo, colors, fonts, illustrations, page layout and sign-up form can&apos;t be changed here, so an edit can&apos;t break them.</p>
        </section>
      </div>
    </>
  );
}
