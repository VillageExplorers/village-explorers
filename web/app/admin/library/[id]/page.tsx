import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { LessonFields } from "@/components/app/LessonFields";
import { MasterForm } from "@/components/app/MasterForm";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import type { LessonBody } from "@/lib/lesson";
import { duplicateMasterAction, saveAdaptationAction, setMasterStatusAction } from "../../actions";

export const metadata = { title: "Library item" };

export default async function MasterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), async (q) => {
    const master = (await q.query<{ id: string; kind: string; title: string; theme: string | null; age_min: number; age_max: number; minutes: number | null; body: LessonBody; status: string; copy_of: string | null; copy_of_id: string | null }>(
      `select m.id, m.kind::text, m.title, m.theme, m.age_min, m.age_max, m.minutes, m.body, m.status::text,
              o.title copy_of, o.id copy_of_id
       from master_resources m left join master_resources o on o.id = m.duplicated_from where m.id = $1`, [id])).rows[0];
    if (!master) return null;
    const versions = (await q.query<{ id: string; label: string; changes: LessonBody; status: string }>(
      "select id, label, changes, status::text from resource_adaptations where master_id = $1 and child_id is null order by label", [id])).rows;
    const personal = (await q.query<{ n: number }>("select count(*)::int n from resource_adaptations where master_id = $1 and child_id is not null", [id])).rows[0].n;
    return { master, versions, personal };
  });
  if (!d) notFound();
  const m = d.master;

  return (
    <>
      <p className="ve-breadcrumb"><Link href="/admin/library">Learning library</Link></p>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">{m.kind} · <span className={`ve-tag${m.status === "draft" ? " ve-tag--draft" : ""}`}>{m.status}</span></p>
          <h1>{m.title}</h1>
          {m.copy_of && <p className="ve-meta">Copied from <Link className="ve-textlink" href={`/admin/library/${m.copy_of_id}`}>{m.copy_of}</Link></p>}
        </div>
        <div className="ve-actions">
          <Link className="ve-btn ve-btn--secondary" href={`/admin/library/${id}/preview`}>Preview</Link>
          <form action={duplicateMasterAction}><input type="hidden" name="id" value={id} /><button className="ve-btn ve-btn--secondary" type="submit">Duplicate</button></form>
          {m.status === "published" ? (
            <form action={setMasterStatusAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="draft" /><button className="ve-btn ve-btn--secondary" type="submit">Unpublish</button></form>
          ) : (
            <form action={setMasterStatusAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="published" /><button className="ve-btn" type="submit">Publish</button></form>
          )}
        </div>
      </div>
      <Flash {...sp} />
      <div className="ve-grid">
        <section className="ve-card ve-box" aria-labelledby="mf-h">
          <h2 id="mf-h">Master version</h2>
          <MasterForm master={m} />
        </section>
        <div className="ve-stack">
          <section className="ve-card ve-box" aria-labelledby="v-h">
            <h2 id="v-h">Versions</h2>
            <p className="ve-muted">Reusable versions by age band or way of taking part. Leave a field empty to use the master&apos;s.{d.personal > 0 ? ` ${d.personal} personal version${d.personal === 1 ? "" : "s"} for individual children also start from this activity.` : ""}</p>
            {d.versions.map((v) => (
              <details key={v.id} className="ve-panel" style={{ padding: "0.75rem 1rem" }}>
                <summary><strong>{v.label}</strong> <span className={`ve-tag${v.status === "draft" ? " ve-tag--draft" : ""}`}>{v.status}</span></summary>
                <form action={saveAdaptationAction} className="ve-stack-sm" style={{ marginTop: "0.75rem" }}>
                  <input type="hidden" name="master_id" value={id} />
                  <input type="hidden" name="id" value={v.id} />
                  <div className="ve-field"><label className="ve-label" htmlFor={`l-${v.id}`}>Version name</label>
                    <input id={`l-${v.id}`} name="label" className="ve-input" defaultValue={v.label} required /></div>
                  <LessonFields body={v.changes} idPrefix={`v-${v.id}`} />
                  <label className="ve-check"><input type="checkbox" name="publish" defaultChecked={v.status === "published"} /> Published</label>
                  <div className="ve-actions"><button className="ve-btn ve-btn--small" type="submit">Save version</button></div>
                </form>
              </details>
            ))}
            <details className="ve-panel" style={{ padding: "0.75rem 1rem" }}>
              <summary><strong>Add a version</strong></summary>
              <form action={saveAdaptationAction} className="ve-stack-sm" style={{ marginTop: "0.75rem" }}>
                <input type="hidden" name="master_id" value={id} />
                <div className="ve-field"><label className="ve-label" htmlFor="l-new">Version name</label>
                  <input id="l-new" name="label" className="ve-input" required placeholder="Ages 2-3, Siblings together, Seated play" /></div>
                <LessonFields idPrefix="v-new" />
                <label className="ve-check"><input type="checkbox" name="publish" /> Publish now</label>
                <div className="ve-actions"><button className="ve-btn ve-btn--small" type="submit">Add version</button></div>
              </form>
            </details>
          </section>
        </div>
      </div>
    </>
  );
}
