import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { MOOD, PARTICIPATION, shortDate } from "@/lib/lesson";

export const metadata = { title: "Learning tracker" };

type Entry = { kind: "done" | "note" | "checkin"; at: string; title: string | null; who: string; participation: string | null; body: string | null; discoveries: string | null; interests: string[] | null; staff_note: string | null; mood: string | null };

/* The tracker records participation, interests and discoveries. It never scores. */
export default async function Tracker({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => {
    const first = (await q.query<{ first_name: string }>("select first_name from children where id = $1", [id])).rows[0].first_name;
    const stats = (await q.query<{ done: number; joined: number; notes: number }>(
      `select (select count(*)::int from activity_completions where child_id = $1) done,
              (select count(*)::int from activity_completions where child_id = $1 and participation in ('dove_in', 'joined_some')) joined,
              (select count(*)::int from observations where child_id = $1) notes`, [id])).rows[0];
    const interests = (await q.query<{ tag: string; n: number }>(
      `select tag, count(*)::int n from observations, unnest(interests) tag where child_id = $1 group by tag order by n desc, tag limit 12`, [id])).rows;
    const entries = (await q.query<Entry>(
      `select * from (
         select 'done' kind, ac.completed_at at, m.title, p.display_name who, ac.participation, o.body, o.discoveries, o.interests, o.staff_note, null mood
         from activity_completions ac join plan_items i on i.id = ac.plan_item_id join master_resources m on m.id = i.master_id
         join profiles p on p.id = ac.completed_by left join observations o on o.id = ac.observation_id where ac.child_id = $1
         union all
         select 'note', o.created_at, m.title, p.display_name, null, o.body, o.discoveries, o.interests, o.staff_note, null
         from observations o join profiles p on p.id = o.author_id left join plan_items i on i.id = o.plan_item_id
         left join master_resources m on m.id = i.master_id
         where o.child_id = $1 and not exists (select 1 from activity_completions ac where ac.observation_id = o.id)
         union all
         select 'checkin', w.created_at, 'Weekly check-in', p.display_name, null, w.highlights, null, null, w.staff_note, w.mood
         from weekly_checkins w join profiles p on p.id = w.author_id where w.child_id = $1
       ) x order by at desc limit 40`, [id])).rows;
    return { first, stats, interests, entries };
  });

  return (
    <div className="ve-stack">
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Learning tracker</p>
          <h1>{d.first}&apos;s discoveries</h1>
          <p className="ve-muted">What {d.first} joined in with, noticed and loved. No grades, ever.</p>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-stats">
        <div className="ve-stat"><b>{d.stats.done}</b><span>Activities explored</span></div>
        <div className="ve-stat"><b>{d.stats.joined}</b><span>Joined in for some or all</span></div>
        <div className="ve-stat"><b>{d.stats.notes}</b><span>Things the grown-ups noticed</span></div>
      </div>
      {d.interests.length > 0 && (
        <section className="ve-card ve-box" aria-labelledby="int-h">
          <h2 id="int-h">Interests spotted</h2>
          <p style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {d.interests.map((i) => <span key={i.tag} className="ve-badge">{i.tag}{i.n > 1 ? ` · ${i.n}` : ""}</span>)}
          </p>
        </section>
      )}
      <section aria-labelledby="tl-h" className="ve-stack-sm">
        <h2 id="tl-h" className="ve-h3" style={{ margin: 0 }}>Along the way</h2>
        {d.entries.length === 0 ? <p className="ve-empty">Nothing yet. When an activity is marked done, it shows up here.</p> : (
          <ol className="ve-timeline">
            {d.entries.map((e, i) => (
              <li key={i}>
                <span className="dot" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={e.kind === "checkin" ? "M5 4h14v12H9l-4 4z" : e.kind === "done" ? "M5 12l4 4 10-10" : "M12 20c-4-3-7-6-7-10a7 7 0 0 1 14 0c0 4-3 7-7 10z"} /></svg>
                </span>
                <div className="ve-card body">
                  <p className="ve-meta">{shortDate(e.at)} · {e.who}</p>
                  <p><strong>{e.title ?? "Observation"}</strong>{e.participation ? ` · ${PARTICIPATION[e.participation]}` : ""}{e.mood ? ` · ${MOOD[e.mood]}` : ""}</p>
                  {e.body && <p>{e.body}</p>}
                  {e.discoveries && <p><strong>Discovery: </strong>{e.discoveries}</p>}
                  {e.interests && e.interests.length > 0 && <p style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{e.interests.map((t) => <span key={t} className="ve-tag">{t}</span>)}</p>}
                  {e.staff_note && <p className="ve-staff-reply"><strong>Village Explorers: </strong>{e.staff_note}</p>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
