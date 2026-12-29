import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { notFound } from "next/navigation";
import { SectionEditor } from "@/components/site-editor/SectionEditor";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { defaultContent, isSection, SECTIONS, validate } from "@/lib/site/sections";
import { discardDraftAction, restoreVersionAction } from "../actions";

type Props = { params: Promise<{ section: string }>; searchParams: Promise<{ ok?: string; error?: string }> };
type Row = { draft: unknown; published: unknown; rev: number; version: number };
type Revision = { id: string; version: number; published_at: string; by: string | null };

const when = (d: string | Date) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).format(new Date(d));

export async function generateMetadata({ params }: Props) {
  const { section } = await params;
  return { title: isSection(section) ? SECTIONS[section].title : "Website" };
}

export default async function WebsiteSectionPage({ params, searchParams }: Props) {
  const { section } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  if (!(s.staffRole === "owner" || s.staffRole === "admin") || !isSection(section)) notFound();
  const { row, history } = await asUser(asSessionUser(s), async (q) => ({
    row: (await q.query<Row>("select draft, published, rev, version from site_sections where key = $1", [section])).rows[0] as Row | undefined,
    history: (await q.query<Revision>(
      `select r.id, r.version, r.published_at, p.display_name by from site_revisions r left join profiles p on p.id = r.published_by
       where r.section = $1 order by r.version desc limit 20`, [section])).rows,
  }));
  const def = SECTIONS[section];
  const stored = row?.draft ?? row?.published;
  // validate() lays stored content over the built-in shape, so the editor always gets every field.
  const initial = stored ? validate(section, stored).value : defaultContent(section);
  const rev = row?.rev ?? 0;
  const restore = (revision: string, label: string) => (
    <form action={restoreVersionAction} data-replaces-draft>
      <input type="hidden" name="section" value={section} /><input type="hidden" name="rev" value={rev} /><input type="hidden" name="revision" value={revision} />
      <Submit className="ve-linkbtn">Load as a draft<span className="ve-sr-only">: {label}</span></Submit>
    </form>
  );

  return (
    <>
      <p className="ve-breadcrumb"><Link href="/admin/website">Website</Link></p>
      <div className="ve-page-head">
        <div>
          <h1>{def.title}</h1>
          <p className="ve-muted">{def.about}</p>
        </div>
      </div>
      <div className="ve-stack" style={{ maxWidth: "52rem" }}>
        <section className="ve-card ve-box" aria-label={`Edit: ${def.title}`}>
          {def.locked && <p className="ve-meta">{def.locked}</p>}
          <SectionEditor section={section} initial={initial} rev={rev} hasDraft={Boolean(row?.draft)} flash={{ ok: sp.ok, error: sp.error }} />
        </section>
        {row?.draft ? (
          <section className="ve-card ve-box" aria-labelledby="discard-h">
            <h2 id="discard-h">Discard this draft</h2>
            <p>Go back to what visitors see now. The draft can&apos;t be recovered.</p>
            <form action={discardDraftAction} data-replaces-draft>
              <input type="hidden" name="section" value={section} /><input type="hidden" name="rev" value={rev} />
              <Submit className="ve-btn ve-btn--small ve-btn--secondary">Discard draft</Submit>
            </form>
          </section>
        ) : null}
        <section className="ve-card ve-box" aria-labelledby="history-h">
          <h2 id="history-h">Earlier versions</h2>
          <p className="ve-meta">Loading a version replaces your draft. Visitors see it only after you publish.</p>
          <ul className="ve-list" data-testid="site-history">
            {history.map((h) => (
              <li key={h.id} className="ve-row">
                <span>Version {h.version}, {when(h.published_at)}{h.by ? ` by ${h.by}` : ""}{h.version === row?.version ? " (on the website now)" : ""}</span>
                {restore(h.id, `version ${h.version}`)}
              </li>
            ))}
            <li className="ve-row">
              <span>Original wording{!row?.version ? " (on the website now)" : ""}</span>
              {restore("original", "original wording")}
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}
