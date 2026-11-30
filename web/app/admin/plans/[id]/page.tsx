import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { addDays, shortDate, weekday } from "@/lib/lesson";
import { addPlanItemAction, publishPlanAction, removePlanItemAction, unpublishPlanAction } from "../../actions";
import { savePlanExtrasAction } from "../../resource-actions";

export const metadata = { title: "Weekly plan" };

export default async function PlanEditor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), async (q) => {
    const plan = (await q.query<{ child_id: string; first_name: string; week_start: string; status: string; published_at: string | null; featured_card: string | null; weekend_note: string | null }>(
      `select p.child_id, c.first_name, p.week_start::text, p.status, p.published_at::text, p.featured_card, p.weekend_note from weekly_plans p
       join children c on c.id = p.child_id where p.id = $1`, [id])).rows[0];
    if (!plan) return null;
    const items = (await q.query<{ id: string; title: string; mstatus: string; label: string | null; personal: boolean; scheduled_on: string | null; personal_note: string | null; informed: string | null; done: number }>(
      `select i.id, m.title, m.status::text mstatus, a.label, a.child_id is not null personal, i.scheduled_on::text, i.personal_note,
              o.body informed, (select count(*)::int from activity_completions ac where ac.plan_item_id = i.id) done
       from plan_items i join master_resources m on m.id = i.master_id
       left join resource_adaptations a on a.id = i.adaptation_id
       left join observations o on o.id = i.informed_by
       where i.plan_id = $1 order by i.scheduled_on nulls last, i.position`, [id])).rows;
    const options = (await q.query<{ master_id: string; title: string; mstatus: string; adaptation_id: string | null; label: string | null; personal: boolean }>(
      `select m.id master_id, m.title, m.status::text mstatus, a.id adaptation_id, a.label, a.child_id is not null personal
       from master_resources m left join resource_adaptations a on a.master_id = m.id and (a.child_id is null or a.child_id = $1)
       where m.status <> 'archived' and (m.collection is null or m.collection = 'adapted')
       order by m.title, a.child_id nulls first, a.label`, [plan.child_id])).rows;
    const cards = (await q.query<{ id: string; title: string; sample: boolean; card: string }>(
      `select id, title, sample, body ->> 'card' card from master_resources where collection = 'around_the_table' and status = 'published'
       order by position, title`)).rows;
    return { plan, items, options, cards };
  });
  if (!d) notFound();
  const days = Array.from({ length: 7 }, (_, i) => addDays(d.plan.week_start, i));
  const groups = new Map<string, { title: string; mstatus: string; rows: typeof d.options }>();
  for (const o of d.options) {
    const g = groups.get(o.master_id) ?? { title: o.title, mstatus: o.mstatus, rows: [] };
    g.rows.push(o);
    groups.set(o.master_id, g);
  }

  return (
    <>
      <p className="ve-breadcrumb"><Link href={`/admin/children/${d.plan.child_id}`}>{d.plan.first_name}</Link></p>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Weekly plan</p>
          <h1>{d.plan.first_name} · week of {shortDate(d.plan.week_start)}</h1>
          <p><span className={`ve-tag${d.plan.status === "draft" ? " ve-tag--draft" : ""}`}>{d.plan.status === "published" ? "Published, families can see it" : "Draft, only the team can see it"}</span></p>
        </div>
        <div className="ve-actions">
          <Link className="ve-btn ve-btn--secondary" href={`/admin/plans/${id}/preview`}>Preview as family</Link>
          {d.plan.status === "published" ? (
            <form action={unpublishPlanAction}><input type="hidden" name="plan_id" value={id} /><button className="ve-btn ve-btn--secondary" type="submit">Unpublish</button></form>
          ) : (
            <form action={publishPlanAction}><input type="hidden" name="plan_id" value={id} /><button className="ve-btn" type="submit" disabled={d.items.length === 0}>Publish week</button></form>
          )}
        </div>
      </div>
      <Flash {...sp} />

      <div className="ve-grid">
        <section className="ve-card ve-box" aria-labelledby="items-h">
          <h2 id="items-h">Activities this week</h2>
          {d.items.length === 0 ? <p className="ve-empty">Nothing planned yet. Add an activity.</p> : (
            <ul className="ve-list">
              {d.items.map((i) => (
                <li key={i.id}>
                  <div className="ve-row">
                    <p><strong>{i.scheduled_on ? `${weekday(i.scheduled_on)} ${shortDate(i.scheduled_on)} · ` : ""}{i.title}</strong></p>
                    {i.done > 0 && <span className="ve-tag">Done {i.done}×</span>}
                  </div>
                  <p className="ve-meta">
                    {i.label ? (i.personal ? `Personal version: ${i.label}` : i.label) : "Master version"}
                    {i.mstatus !== "published" ? " · library draft, publish it first" : ""}
                  </p>
                  {i.personal_note && <p className="ve-meta">Note to family: {i.personal_note}</p>}
                  {i.informed && <p className="ve-staff-reply">Adapted after: &ldquo;{i.informed}&rdquo;</p>}
                  <form action={removePlanItemAction}>
                    <input type="hidden" name="plan_id" value={id} /><input type="hidden" name="item_id" value={i.id} />
                    <button className="ve-linkbtn" type="submit">Remove</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="ve-card ve-box" aria-labelledby="add-h">
          <h2 id="add-h">Add an activity</h2>
          <form action={addPlanItemAction} className="ve-stack-sm">
            <input type="hidden" name="plan_id" value={id} />
            <div className="ve-field">
              <label className="ve-label" htmlFor="choice">Activity and version</label>
              <select id="choice" name="choice" className="ve-select" required>
                {[...groups.entries()].map(([mid, g]) => (
                  <optgroup key={mid} label={`${g.title}${g.mstatus === "draft" ? " (draft)" : ""}`}>
                    <option value={`${mid}:`}>{g.title}: master version</option>
                    {g.rows.filter((r) => r.adaptation_id).map((r) => (
                      <option key={r.adaptation_id} value={`${mid}:${r.adaptation_id}`}>{g.title}: {r.personal ? `for ${d.plan.first_name}, ` : ""}{r.label}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="ve-field">
              <label className="ve-label" htmlFor="day">Day</label>
              <select id="day" name="scheduled_on" className="ve-select">
                <option value="">Any day this week</option>
                {days.map((x) => <option key={x} value={x}>{weekday(x)} {shortDate(x)}</option>)}
              </select>
            </div>
            <div className="ve-field">
              <label className="ve-label" htmlFor="note">Note for the family (optional)</label>
              <textarea id="note" name="personal_note" className="ve-textarea" style={{ minHeight: "4rem" }} />
            </div>
            <div className="ve-actions"><button className="ve-btn ve-btn--secondary" type="submit">Add to week</button></div>
          </form>
        </section>

        <section className="ve-card ve-box" aria-labelledby="extras-h">
          <h2 id="extras-h">Around the Table and Weekend Preview</h2>
          <form action={savePlanExtrasAction} className="ve-stack-sm">
            <input type="hidden" name="plan_id" value={id} />
            <div className="ve-field"><label className="ve-label" htmlFor="pl-card">This week&apos;s featured card</label>
              <select id="pl-card" name="featured_card" className="ve-select" defaultValue={d.plan.featured_card ?? ""}>
                <option value="">None</option>
                {d.cards.map((c) => <option key={c.id} value={c.id}>{c.card === "game" ? "Game: " : "Topic: "}{c.title}{c.sample ? " (sample)" : ""}</option>)}
              </select></div>
            <div className="ve-field"><label className="ve-label" htmlFor="pl-wk">Weekend Preview note (optional)</label>
              <textarea id="pl-wk" name="weekend_note" className="ve-textarea" style={{ minHeight: "4rem" }} defaultValue={d.plan.weekend_note ?? ""}
                placeholder="What to gather, borrow or buy for next week" /></div>
            <p className="ve-hint">Families see the next published week&apos;s theme and materials automatically; this note adds to it.</p>
            <div className="ve-actions"><button className="ve-btn ve-btn--secondary" type="submit">Save</button></div>
          </form>
        </section>
      </div>
    </>
  );
}
