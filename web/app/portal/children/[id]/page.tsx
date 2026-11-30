import Link from "next/link";
import { notFound } from "next/navigation";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { childPerms, currentWeek } from "@/lib/family";
import { dayOfMonth, shortDate, weekday, PARTICIPATION } from "@/lib/lesson";
import { featuredCard, weekendPreview } from "@/lib/resources";
import { SampleTag } from "@/components/app/Resources";

export const metadata = { title: "This week" };

export default async function ChildHome({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => {
    const child = (await q.query<{ first_name: string }>("select first_name from children where id = $1", [id])).rows[0];
    const perms = await childPerms(q, id);
    const week = perms.view_plan ? await currentWeek(q, id) : null;
    const profile = (await q.query<{ interests: string[] }>("select interests from learning_profiles where child_id = $1", [id])).rows[0];
    const recent = (await q.query<{ title: string; participation: string; completed_at: string; by: string }>(
      `select m.title, ac.participation, ac.completed_at::text, p.display_name by
       from activity_completions ac join plan_items i on i.id = ac.plan_item_id join master_resources m on m.id = i.master_id
       join profiles p on p.id = ac.completed_by where ac.child_id = $1 order by ac.completed_at desc limit 3`, [id])).rows;
    const preview = week ? await weekendPreview(q, id, week.plan.week_start) : null;
    const card = week ? await featuredCard(q, week.plan.id) : null;
    const weekNote = week ? (await q.query<{ n: string | null }>("select weekend_note n from weekly_plans where id = $1", [week.plan.id])).rows[0]?.n ?? null : null;
    return { child, perms, week, profile, recent, preview, card, weekNote };
  });
  if (!d.child) notFound();
  const t = d.week?.todays;

  return (
    <div className="ve-stack">
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">{d.child.first_name}&apos;s week</p>
          <h1>{d.week ? (d.week.isThisWeek ? "This week" : `Week of ${shortDate(d.week.plan.week_start)}`) : `${d.child.first_name}`}</h1>
        </div>
        <Link className="ve-btn ve-btn--secondary ve-btn--small" href={`/portal/children/${id}/explorer`}>My Explorer</Link>
      </div>

      {!d.perms.view_plan ? (
        <div className="ve-card ve-box">
          <p>You have access to {d.child.first_name}&apos;s photos, not their learning plans.</p>
          {d.perms.view_photos && <p><Link className="ve-btn ve-btn--small" href={`/portal/children/${id}/photos`}>See photos</Link></p>}
        </div>
      ) : !d.week || !t ? (
        <p className="ve-empty">{d.child.first_name}&apos;s next plan isn&apos;t published yet. Bianca and Alex will share it soon.</p>
      ) : (
        <>
          <section className="ve-today" aria-labelledby="today-h">
            <p className="ve-eyebrow" id="today-h">{d.week.todayIsScheduled ? "Today's activity" : d.week.isThisWeek ? "Up next" : `Coming up ${t.scheduled_on ? `on ${weekday(t.scheduled_on)}` : ""}`}</p>
            <h2 style={{ fontSize: "var(--ve-step-3)", lineHeight: 1.1 }}>{t.title}</h2>
            <p>{t.minutes ? `${t.minutes} minutes` : ""}{t.theme ? ` · ${t.theme}` : ""}{t.personal ? " · made for " + d.child.first_name : ""}{t.done ? " · done" : ""}</p>
            <Link className="ve-btn ve-btn--honey" href={`/portal/children/${id}/activity/${t.id}`}>{t.done ? "See the activity" : "Let's start"}</Link>
          </section>

          <section aria-labelledby="week-h" className="ve-stack-sm">
            <h2 id="week-h" className="ve-h3" style={{ margin: 0 }}>The whole week</h2>
            <ol className="ve-week">
              {d.week.items.map((i) => (
                <li key={i.id}>
                  <Link href={`/portal/children/${id}/activity/${i.id}`}>
                    <span className="day">{i.scheduled_on ? <>{weekday(i.scheduled_on)}<b>{dayOfMonth(i.scheduled_on)}</b></> : <>Any<b>·</b></>}</span>
                    <span><span className="title">{i.title}</span><br /><span className="ve-meta">{i.label ?? "Activity"}{i.minutes ? ` · ${i.minutes} min` : ""}</span></span>
                    {i.done ? <span className="ve-tag">Done</span> : <span aria-hidden="true">›</span>}
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      {(d.preview || d.weekNote) && (
        <section className="ve-card ve-box" aria-labelledby="weekend-h" data-testid="weekend-preview">
          <h2 id="weekend-h">Weekend Preview</h2>
          {d.preview ? (
            <>
              <p>Next up{d.preview.themes.length ? <>: <strong>{d.preview.themes.join(", ")}</strong></> : ""}, the week of {shortDate(d.preview.week_start)}.</p>
              {d.preview.materials.length > 0 && (
                <><p className="ve-meta">What to gather, borrow or buy</p>
                  <ul className="ve-checklist-plain">{d.preview.materials.map((m) => <li key={m}>{m}</li>)}</ul></>
              )}
              {d.preview.weekend_note && <p className="ve-muted">{d.preview.weekend_note}</p>}
            </>
          ) : <p className="ve-muted">{d.weekNote}</p>}
        </section>
      )}

      {d.card && (
        <section className="ve-card ve-box" aria-labelledby="card-h">
          <header><h2 id="card-h">This week&apos;s Around the Table card</h2><SampleTag show={d.card.sample} /></header>
          <p className="ve-lede" style={{ margin: 0 }}>{d.card.body.prompt}</p>
          {d.card.body.toddler && <p><strong>Little ones can join: </strong>{d.card.body.toddler}</p>}
          <p><Link className="ve-textlink" href="/portal/table">More cards and games</Link></p>
        </section>
      )}

      <div className="ve-grid">
        {d.profile && d.profile.interests.length > 0 && (
          <section className="ve-card ve-box" aria-labelledby="int-h">
            <h2 id="int-h">{d.child.first_name} loves</h2>
            <p style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{d.profile.interests.map((x) => <span key={x} className="ve-badge">{x}</span>)}</p>
          </section>
        )}
        {d.perms.view_plan && (
          <section className="ve-card ve-box" aria-labelledby="rec-h">
            <header><h2 id="rec-h">Lately</h2><Link className="ve-textlink" href={`/portal/children/${id}/tracker`}>Learning tracker</Link></header>
            {d.recent.length === 0 ? <p className="ve-meta">Nothing logged yet this month.</p> : (
              <ul className="ve-list">
                {d.recent.map((r, i) => <li key={i}><p><strong>{r.title}</strong></p><p className="ve-meta">{PARTICIPATION[r.participation]} · {r.by} · {shortDate(r.completed_at)}</p></li>)}
              </ul>
            )}
          </section>
        )}
        {d.perms.view_photos && (
          <section className="ve-card ve-box">
            <h2>Photos</h2>
            <p><Link className="ve-textlink" href={`/portal/children/${id}/photos`}>See {d.child.first_name}&apos;s photos</Link></p>
          </section>
        )}
        <section className="ve-card ve-box">
          <h2>Highlights</h2>
          <p><Link className="ve-textlink" href={`/portal/children/${id}/highlights`}>Small wins, funny quotes and photos</Link></p>
        </section>
      </div>
    </div>
  );
}
