import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { LessonFields } from "@/components/app/LessonFields";
import { MasterForm } from "@/components/app/MasterForm";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import type { LessonBody } from "@/lib/lesson";
import { duplicateMasterAction, saveAdaptationAction, setMasterStatusAction } from "../../actions";
import { saveAnotherWayAction } from "../../resource-actions";
import { COLLECTIONS, type Collection, type ResourceBody } from "@/lib/resources";

export const metadata = { title: "Library item" };

export default async function MasterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), async (q) => {
    const master = (await q.query<{ id: string; kind: string; title: string; theme: string | null; age_min: number; age_max: number; minutes: number | null; body: LessonBody & ResourceBody; status: string; copy_of: string | null; copy_of_id: string | null; related: string[] }>(
      `select m.id, m.kind::text, m.title, m.theme, m.age_min, m.age_max, m.minutes, m.body, m.status::text, m.related,
              o.title copy_of, o.id copy_of_id
       from master_resources m left join master_resources o on o.id = m.duplicated_from where m.id = $1`, [id])).rows[0];
    if (!master) return null;
    const versions = (await q.query<{ id: string; label: string; changes: LessonBody; status: string }>(
      "select id, label, changes, status::text from resource_adaptations where master_id = $1 and child_id is null order by label", [id])).rows;
    const personal = (await q.query<{ n: number }>("select count(*)::int n from resource_adaptations where master_id = $1 and child_id is not null", [id])).rows[0].n;
    const resources = (await q.query<{ id: string; title: string; collection: Collection; sample: boolean }>(
      `select id, title, collection, sample from master_resources where collection in ('coloring', 'adapted', 'training', 'picky_eater', 'on_the_go')
       and status = 'published' order by collection, position, title`)).rows;
    return { master, versions, personal, resources };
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

          <section className="ve-card ve-box" aria-labelledby="aw-h">
            <h2 id="aw-h">Try it another way</h2>
            <p className="ve-muted">Shown inside the activity for families. Leave all three empty to hide it.</p>
            <form action={saveAnotherWayAction} className="ve-stack-sm">
              <input type="hidden" name="id" value={id} />
              <div className="ve-field"><label className="ve-label" htmlFor="aw-short">A shorter version</label>
                <textarea id="aw-short" name="shorter" className="ve-textarea" style={{ minHeight: "3.5rem" }} defaultValue={m.body.another_way?.shorter ?? ""} /></div>
              <div className="ve-field"><label className="ve-label" htmlFor="aw-swap">Materials swaps</label>
                <textarea id="aw-swap" name="swaps" className="ve-textarea" style={{ minHeight: "3.5rem" }} defaultValue={m.body.another_way?.swaps ?? ""} /></div>
              <div className="ve-field"><label className="ve-label" htmlFor="aw-sib">When siblings join</label>
                <textarea id="aw-sib" name="siblings" className="ve-textarea" style={{ minHeight: "3.5rem" }} defaultValue={m.body.another_way?.siblings ?? ""} /></div>
              {d.resources.length > 0 && (
                <fieldset className="ve-stack-sm">
                  <legend className="ve-label">Related family resources (coloring sheets, adapted ideas, training videos, recipes)</legend>
                  {d.resources.map((r) => (
                    <label key={r.id} className="ve-check"><input type="checkbox" name="related" value={r.id} defaultChecked={m.related.includes(r.id)} />{" "}
                      {COLLECTIONS[r.collection].short}: {r.title}{r.sample ? " (sample)" : ""}</label>
                  ))}
                </fieldset>
              )}
              <div className="ve-actions"><button className="ve-btn ve-btn--small" type="submit">Save</button></div>
            </form>
          </section>
        </div>
      </div>
    </>
  );
}
