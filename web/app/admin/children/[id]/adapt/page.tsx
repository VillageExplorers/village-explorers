import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { addDays, mergeLesson, mondayOf, PARTICIPATION, shortDate, todayISO, type LessonBody } from "@/lib/lesson";
import { adaptNextAction } from "../../../actions";

export const metadata = { title: "Adapt an activity" };

/*
  The feedback loop in one screen: what a caregiver noticed, the activity it
  was about, and a form to write a version of the next activity for this one
  child. The new version is added to the chosen week as a draft.
*/
export default async function AdaptPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ obs?: string; base?: string; ok?: string; error?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const uuidOk = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
  const d = await asUser(asSessionUser(s), async (q) => {
    const child = (await q.query<{ first_name: string }>("select first_name from children where id = $1", [id])).rows[0];
    if (!child) return null;
    const obs = uuidOk(sp.obs)
      ? (await q.query<{ id: string; body: string; interests: string[]; discoveries: string | null; author: string; created_at: string; master_id: string | null; adaptation_id: string | null; participation: string | null }>(
          `select o.id, o.body, o.interests, o.discoveries, p.display_name author, o.created_at::text, i.master_id, i.adaptation_id, ac.participation
           from observations o join profiles p on p.id = o.author_id left join plan_items i on i.id = o.plan_item_id
           left join activity_completions ac on ac.observation_id = o.id
           where o.id = $1 and o.child_id = $2`, [sp.obs, id])).rows[0]
      : undefined;
    const masters = (await q.query<{ id: string; title: string; kind: string; theme: string | null; minutes: number | null; age_min: number; age_max: number; body: LessonBody }>(
      "select id, title, kind::text, theme, minutes, age_min, age_max, body from master_resources where status = 'published' order by title")).rows;
    const adaptations = (await q.query<{ id: string; master_id: string; label: string; changes: LessonBody; child_id: string | null }>(
      "select id, master_id, label, changes, child_id from resource_adaptations where child_id is null or child_id = $1 order by label", [id])).rows;
    return { child, obs, masters, adaptations };
  });
  if (!d) notFound();

  const baseMasterId = uuidOk(sp.base) ?? d.obs?.master_id ?? d.masters[0]?.id;
  const master = d.masters.find((m) => m.id === baseMasterId) ?? d.masters[0];
  const from = d.adaptations.find((a) => a.id === d.obs?.adaptation_id && a.master_id === master?.id) ?? null;
  const base = master ? mergeLesson(master, from) : null;
  const nextMonday = addDays(mondayOf(todayISO()), 7);

  return (
    <>
      <p className="ve-breadcrumb"><Link href={`/admin/children/${id}`}>{d.child.first_name}</Link></p>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Feedback loop</p>
          <h1>Adapt the next activity for {d.child.first_name}</h1>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-grid">
        <div className="ve-stack">
          {d.obs ? (
            <section className="ve-card ve-box" aria-labelledby="obs-h">
              <h2 id="obs-h">What {d.obs.author} noticed</h2>
              <p className="ve-meta">{shortDate(d.obs.created_at)}{d.obs.participation ? ` · ${PARTICIPATION[d.obs.participation]}` : ""}</p>
              <p>&ldquo;{d.obs.body}&rdquo;</p>
              {d.obs.discoveries && <p><strong>Discovery: </strong>{d.obs.discoveries}</p>}
              {d.obs.interests.length > 0 && <p className="ve-chips" style={{ display: "flex" }}>{d.obs.interests.map((t) => <span key={t} className="ve-tag">{t}</span>)}</p>}
            </section>
          ) : (
            <p className="ve-empty">Pick an observation from <Link className="ve-textlink" href="/admin/feedback">caregiver feedback</Link> to adapt from it, or start from any library activity.</p>
          )}
          <section className="ve-card ve-box" aria-labelledby="base-h">
            <h2 id="base-h">Start from</h2>
            <ul className="ve-list">
              {d.masters.map((m) => (
                <li key={m.id} className="ve-row">
                  <span>{m.title}</span>
                  {m.id === master?.id ? <span className="ve-tag">Selected</span> : (
                    <Link className="ve-textlink" href={`/admin/children/${id}/adapt?base=${m.id}${d.obs ? `&obs=${d.obs.id}` : ""}`}>Use this</Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>

        {base && master && (
          <section className="ve-card ve-box" aria-labelledby="form-h">
            <h2 id="form-h">{master.title}: a version for {d.child.first_name}</h2>
            <p className="ve-muted">Starts from {from ? `"${from.label}"` : "the master version"}. Only {d.child.first_name}&apos;s family and permitted caregivers will see it, once the week is published.</p>
            <form action={adaptNextAction} className="ve-stack-sm">
              <input type="hidden" name="child_id" value={id} />
              <input type="hidden" name="master_id" value={master.id} />
              <input type="hidden" name="from_id" value={from?.id ?? ""} />
              <input type="hidden" name="observation_id" value={d.obs?.id ?? ""} />
              <div className="ve-field"><label className="ve-label" htmlFor="a-label">Name this version</label>
                <input id="a-label" name="label" className="ve-input" required defaultValue={`${d.child.first_name}: `} /></div>
              <div className="ve-field"><label className="ve-label" htmlFor="a-goal">Goal</label>
                <input id="a-goal" name="goal" className="ve-input" defaultValue={base.goal ?? ""} /></div>
              <div className="ve-field"><label className="ve-label" htmlFor="a-mat">Materials (one per line)</label>
                <textarea id="a-mat" name="materials" className="ve-textarea" defaultValue={(base.materials ?? []).join("\n")} /></div>
              <div className="ve-field"><label className="ve-label" htmlFor="a-steps">Steps (one per line)</label>
                <textarea id="a-steps" name="steps" className="ve-textarea" defaultValue={(base.steps ?? []).join("\n")} /></div>
              <div className="ve-field"><label className="ve-label" htmlFor="a-ask">Wonder together</label>
                <input id="a-ask" name="ask" className="ve-input" defaultValue={base.ask ?? ""} /></div>
              <div className="ve-field"><label className="ve-label" htmlFor="a-tip">Caregiver tip</label>
                <input id="a-tip" name="tip" className="ve-input" defaultValue={base.tip ?? ""} /></div>
              <div className="ve-form-grid">
                <div className="ve-field"><label className="ve-label" htmlFor="a-week">Add to the week starting</label>
                  <input id="a-week" name="week_start" type="date" className="ve-input" defaultValue={nextMonday} required /></div>
                <div className="ve-field"><label className="ve-label" htmlFor="a-day">On</label>
                  <input id="a-day" name="scheduled_on" type="date" className="ve-input" defaultValue={addDays(nextMonday, 1)} /></div>
              </div>
              <div className="ve-field"><label className="ve-label" htmlFor="a-note">Note for the family</label>
                <textarea id="a-note" name="personal_note" className="ve-textarea" style={{ minHeight: "4rem" }} /></div>
              <div className="ve-actions"><Submit className="ve-btn">Create version and add to week</Submit></div>
            </form>
          </section>
        )}
      </div>
    </>
  );
}
