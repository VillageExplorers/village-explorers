import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { childPerms } from "@/lib/family";
import { MOOD, shortDate } from "@/lib/lesson";
import { checkInAction } from "@/app/portal/actions";

export const metadata = { title: "Weekly check-in" };

export default async function CheckIn({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => {
    const first = (await q.query<{ first_name: string }>("select first_name from children where id = $1", [id])).rows[0].first_name;
    const perms = await childPerms(q, id);
    const past = (await q.query<{ week_start: string; who: string; mood: string | null; highlights: string | null; staff_note: string | null }>(
      `select w.week_start::text, p.display_name who, w.mood, w.highlights, w.staff_note from weekly_checkins w
       join profiles p on p.id = w.author_id where w.child_id = $1 order by w.created_at desc limit 8`, [id])).rows;
    // My own saved highlights not yet in a check-in, to bring in.
    const mine = (await q.query<{ id: string; kind: string; body: string }>(
      `select id, kind, body from highlights where child_id = $1 and author_id = auth.uid() and checkin_id is null
       order by created_at desc limit 10`, [id])).rows;
    return { first, perms, past, mine };
  });
  const can = d.perms.log || d.perms.guardian;

  return (
    <div className="ve-stack" style={{ maxWidth: "44rem" }}>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Weekly check-in</p>
          <h1>How was {d.first}&apos;s week?</h1>
          <p className="ve-muted">Two minutes, once a week. It goes to Bianca and Alex and shapes next week&apos;s plan.</p>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      {can ? (
        <form action={checkInAction} className="ve-card ve-box">
          <input type="hidden" name="child_id" value={id} />
          <fieldset className="ve-chips">
            <legend className="ve-label">Overall</legend>
            {Object.entries(MOOD).map(([k, v]) => <label key={k} className="ve-chip"><input type="radio" name="mood" value={k} /><span>{v}</span></label>)}
          </fieldset>
          <div className="ve-field"><label className="ve-label" htmlFor="hi">A highlight</label>
            <textarea id="hi" name="highlights" className="ve-textarea" style={{ minHeight: "5rem" }} /></div>
          <div className="ve-field"><label className="ve-label" htmlFor="tr">Anything tricky?</label>
            <textarea id="tr" name="tricky" className="ve-textarea" style={{ minHeight: "5rem" }} /></div>
          <div className="ve-field"><label className="ve-label" htmlFor="nx">Something to try next week</label>
            <textarea id="nx" name="next_week" className="ve-textarea" style={{ minHeight: "5rem" }} /></div>
          {d.mine.length > 0 && (
            <fieldset className="ve-stack-sm" data-testid="checkin-highlights">
              <legend className="ve-label">Bring in saved highlights</legend>
              {d.mine.map((h) => (
                <label key={h.id} className="ve-check"><input type="checkbox" name="highlight_ids" value={h.id} /> {h.kind === "photo" ? `Photo: ${h.body || "untitled"}` : h.body}</label>
              ))}
            </fieldset>
          )}
          <div className="ve-actions"><button className="ve-btn" type="submit">Send check-in</button></div>
        </form>
      ) : (
        <p className="ve-empty">Check-ins are shared by the family and the caregivers they&apos;ve asked to share notes.</p>
      )}
      {d.past.length > 0 && (
        <section className="ve-card ve-box" aria-labelledby="past-h">
          <h2 id="past-h">Earlier check-ins</h2>
          <ul className="ve-list">
            {d.past.map((p, i) => (
              <li key={i}>
                <p className="ve-meta">Week of {shortDate(p.week_start)} · {p.who}{p.mood ? ` · ${MOOD[p.mood]}` : ""}</p>
                {p.highlights && <p>{p.highlights}</p>}
                {p.staff_note && <p className="ve-staff-reply"><strong>Village Explorers: </strong>{p.staff_note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
