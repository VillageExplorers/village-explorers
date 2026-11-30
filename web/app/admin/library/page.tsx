import Link from "next/link";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";

export const metadata = { title: "Learning library" };

export default async function Library({ searchParams }: { searchParams: Promise<{ status?: string; ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const status = ["draft", "published", "archived"].includes(sp.status ?? "") ? sp.status! : null;
  const rows = await asUser(asSessionUser(s), async (q) =>
    (await q.query<{ id: string; title: string; kind: string; theme: string | null; age_min: number; age_max: number; minutes: number | null; status: string; versions: number; uses: number; copy_of: string | null }>(
      `select m.id, m.title, m.kind::text, m.theme, m.age_min, m.age_max, m.minutes, m.status::text,
              (select count(*)::int from resource_adaptations a where a.master_id = m.id and a.child_id is null) versions,
              (select count(*)::int from plan_items i where i.master_id = m.id) uses,
              (select o.title from master_resources o where o.id = m.duplicated_from) copy_of
       from master_resources m where m.collection is null and ($1::text is null or m.status::text = $1) order by m.status, m.title`, [status])).rows);
  const tabs = [["All", null], ["Published", "published"], ["Drafts", "draft"], ["Archived", "archived"]] as const;
  return (
    <>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Write once, reuse every week</p>
          <h1>Learning library</h1>
          <p className="ve-muted">Write an activity once, add versions by age or way of taking part, then reuse it in any child&apos;s week.</p>
        </div>
        <Link className="ve-btn" href="/admin/library/new">New activity or lesson</Link>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <nav aria-label="Filter" className="ve-child-switch">
        {tabs.map(([label, v]) => (
          <Link key={label} href={v ? `/admin/library?status=${v}` : "/admin/library"} aria-current={status === v ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
      <section className="ve-card ve-box">
        {rows.length === 0 ? <p className="ve-empty">Nothing here yet.</p> : (
          <table className="ve-table">
            <thead><tr><th>Title</th><th>Type</th><th>Ages</th><th>Versions</th><th>Used in plans</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td data-label="Title"><Link className="ve-textlink" href={`/admin/library/${r.id}`}>{r.title}</Link>{r.copy_of ? <div className="ve-meta">Copy of {r.copy_of}</div> : null}</td>
                  <td data-label="Type">{r.kind}{r.theme ? ` · ${r.theme}` : ""}</td>
                  <td data-label="Ages">{r.age_min}–{r.age_max}{r.minutes ? ` · ${r.minutes} min` : ""}</td>
                  <td data-label="Versions">{r.versions}</td>
                  <td data-label="Used in plans">{r.uses}</td>
                  <td data-label="Status"><span className={`ve-tag${r.status === "draft" ? " ve-tag--draft" : r.status === "archived" ? " ve-tag--clay" : ""}`}>{r.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
