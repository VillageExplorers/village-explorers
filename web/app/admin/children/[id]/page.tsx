import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { addDays, ageFrom, mondayOf, PARTICIPATION, shortDate, todayISO } from "@/lib/lesson";
import { createPlanAction, saveProfileAction } from "../../actions";

export const metadata = { title: "My Explorer" };

export default async function ChildWorkspace({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), async (q) => {
    const child = (await q.query<{ first_name: string; birth_month: string | null; family_id: string; family: string }>(
      "select c.first_name, c.birth_month::text, c.family_id, f.name family from children c join families f on f.id = c.family_id where c.id = $1", [id])).rows[0];
    if (!child) return null;
    const profile = (await q.query<{ interests: string[]; goals: string[]; preferences: string[]; routines: { note?: string } }>(
      "select interests, goals, preferences, routines from learning_profiles where child_id = $1", [id])).rows[0];
    const support = (await q.query<{ needs: string[]; communication: string | null; caregiver_guidance: string | null }>(
      "select needs, communication, caregiver_guidance from child_support_needs where child_id = $1", [id])).rows[0];
    const plans = (await q.query<{ id: string; week_start: string; status: string; items: number }>(
      `select p.id, p.week_start::text, p.status, (select count(*)::int from plan_items i where i.plan_id = p.id) items
       from weekly_plans p where p.child_id = $1 order by p.week_start desc`, [id])).rows;
    const feedback = (await q.query<{ id: string; body: string; author: string; created_at: string; participation: string | null; title: string | null; reviewed: boolean }>(
      `select o.id, o.body, p.display_name author, o.created_at::text, ac.participation, m.title, o.reviewed_at is not null reviewed
       from observations o join profiles p on p.id = o.author_id
       left join activity_completions ac on ac.observation_id = o.id
       left join plan_items i on i.id = o.plan_item_id left join master_resources m on m.id = i.master_id
       where o.child_id = $1 order by o.created_at desc limit 6`, [id])).rows;
    return { child, profile, support, plans, feedback };
  });
  if (!d) notFound();
  const nextMonday = addDays(mondayOf(todayISO()), 7);

  return (
    <>
      <p className="ve-breadcrumb"><Link href={`/admin/families/${d.child.family_id}`}>{d.child.family}</Link></p>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">My Explorer</p>
          <h1>{d.child.first_name}{ageFrom(d.child.birth_month) !== null ? `, ${ageFrom(d.child.birth_month)}` : ""}</h1>
        </div>
        <Link className="ve-btn ve-btn--secondary" href={`/admin/children/${id}/adapt`}>Adapt an activity for {d.child.first_name}</Link>
      </div>
      <Flash {...sp} />

      <div className="ve-grid">
        <section className="ve-card ve-box" aria-labelledby="prof-h">
          <h2 id="prof-h">Learning profile</h2>
          <p className="ve-muted">A living picture of how {d.child.first_name} learns, never a report card. Separate items with commas.</p>
          <form action={saveProfileAction} className="ve-stack-sm">
            <input type="hidden" name="child_id" value={id} />
            <div className="ve-field"><label className="ve-label" htmlFor="p-int">Interests</label>
              <textarea id="p-int" name="interests" className="ve-textarea" style={{ minHeight: "4rem" }} defaultValue={d.profile?.interests.join(", ")} /></div>
            <div className="ve-field"><label className="ve-label" htmlFor="p-goals">Things we&apos;re working toward</label>
              <textarea id="p-goals" name="goals" className="ve-textarea" style={{ minHeight: "4rem" }} defaultValue={d.profile?.goals.join(", ")} /></div>
            <div className="ve-field"><label className="ve-label" htmlFor="p-pref">How {d.child.first_name} likes to learn</label>
              <textarea id="p-pref" name="preferences" className="ve-textarea" style={{ minHeight: "4rem" }} defaultValue={d.profile?.preferences.join(", ")} /></div>
            <div className="ve-field"><label className="ve-label" htmlFor="p-rout">Routines and rhythm</label>
              <textarea id="p-rout" name="routines" className="ve-textarea" style={{ minHeight: "4rem" }} defaultValue={d.profile?.routines?.note ?? ""} /></div>
            <h3 className="ve-label" style={{ margin: "0.5rem 0 0", fontFamily: "var(--ve-font-body)" }}>Support needs (restricted)</h3>
            <p className="ve-hint">Only guardians and caregivers with the &quot;support needs in full&quot; permission see these. Others see only the short guidance.</p>
            <div className="ve-field"><label className="ve-label" htmlFor="p-needs">Needs</label>
              <textarea id="p-needs" name="needs" className="ve-textarea" style={{ minHeight: "4rem" }} defaultValue={d.support?.needs.join(", ")} /></div>
            <div className="ve-field"><label className="ve-label" htmlFor="p-comm">Communication</label>
              <input id="p-comm" name="communication" className="ve-input" defaultValue={d.support?.communication ?? ""} /></div>
            <div className="ve-field"><label className="ve-label" htmlFor="p-guid">Short guidance for every caregiver</label>
              <input id="p-guid" name="caregiver_guidance" className="ve-input" defaultValue={d.support?.caregiver_guidance ?? ""} /></div>
            <div className="ve-actions"><Submit className="ve-btn">Save profile</Submit></div>
          </form>
        </section>

        <div className="ve-stack">
          <section className="ve-card ve-box" aria-labelledby="plans-h">
            <h2 id="plans-h">Weekly plans</h2>
            {d.plans.length === 0 ? <p className="ve-empty">No weeks yet.</p> : (
              <ul className="ve-list">
                {d.plans.map((p) => (
                  <li key={p.id} className="ve-row">
                    <Link className="ve-textlink" href={`/admin/plans/${p.id}`}>Week of {shortDate(p.week_start)}</Link>
                    <span className={`ve-tag${p.status === "draft" ? " ve-tag--draft" : ""}`}>{p.status} · {p.items}</span>
                  </li>
                ))}
              </ul>
            )}
            <form action={createPlanAction} className="ve-inline-form">
              <input type="hidden" name="child_id" value={id} />
              <div className="ve-field">
                <label className="ve-label" htmlFor="wk">Schedule a week starting</label>
                <input id="wk" name="week_start" type="date" className="ve-input" defaultValue={nextMonday} required />
              </div>
              <Submit className="ve-btn ve-btn--secondary">Create week</Submit>
            </form>
          </section>

          <section className="ve-card ve-box" aria-labelledby="fb-h">
            <header><h2 id="fb-h">From caregivers</h2><Link className="ve-textlink" href="/admin/feedback">All feedback</Link></header>
            {d.feedback.length === 0 ? <p className="ve-empty">No observations yet.</p> : (
              <ul className="ve-list">
                {d.feedback.map((f) => (
                  <li key={f.id}>
                    <p className="ve-meta">{f.author} · {shortDate(f.created_at)}{f.title ? ` · ${f.title}` : ""}{f.participation ? ` · ${PARTICIPATION[f.participation]}` : ""}</p>
                    <p>{f.body}</p>
                    <p><Link className="ve-textlink" href={`/admin/children/${id}/adapt?obs=${f.id}`}>Adapt the next activity from this</Link>{f.reviewed ? " · reviewed" : ""}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
