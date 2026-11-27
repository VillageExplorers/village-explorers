import Link from "next/link";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { MOOD, PARTICIPATION, shortDate } from "@/lib/lesson";
import { reviewFeedbackAction } from "../actions";

export const metadata = { title: "Caregiver feedback" };

type Item = {
  kind: "observation" | "checkin"; id: string; child_id: string; first_name: string; author: string; created_at: string;
  body: string | null; interests: string[] | null; discoveries: string | null; participation: string | null; title: string | null;
  mood: string | null; tricky: string | null; next_week: string | null; reviewed_at: string | null; staff_note: string | null;
};

/** Everything caregivers shared for families you're assigned to; unreviewed first. */
export default async function Feedback({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; all?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const items = await asUser(asSessionUser(s), async (q) =>
    (await q.query<Item>(
      `select * from (
         select 'observation' kind, o.id, o.child_id, c.first_name, p.display_name author, o.created_at::text, o.body, o.interests,
                o.discoveries, ac.participation, m.title, null mood, null tricky, null next_week, o.reviewed_at::text, o.staff_note
         from observations o join children c on c.id = o.child_id join profiles p on p.id = o.author_id
         left join activity_completions ac on ac.observation_id = o.id
         left join plan_items i on i.id = o.plan_item_id left join master_resources m on m.id = i.master_id
         union all
         select 'checkin', w.id, w.child_id, c.first_name, p.display_name, w.created_at::text, w.highlights, null, null, null,
                'Weekly check-in', w.mood, w.tricky, w.next_week, w.reviewed_at::text, w.staff_note
         from weekly_checkins w join children c on c.id = w.child_id join profiles p on p.id = w.author_id
       ) x where ($1 or reviewed_at is null) order by reviewed_at is not null, created_at desc limit 60`, [sp.all === "1"])).rows);

  return (
    <>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Feedback loop</p>
          <h1>Caregiver feedback</h1>
          <p className="ve-muted">What families and caregivers noticed. Review it, reply with a short note, and adapt the next activity.</p>
        </div>
        <Link className="ve-btn ve-btn--secondary" href={sp.all === "1" ? "/admin/feedback" : "/admin/feedback?all=1"}>{sp.all === "1" ? "Show only new" : "Include reviewed"}</Link>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      {items.length === 0 ? <p className="ve-empty">Nothing new to review.</p> : (
        <div className="ve-stack">
          {items.map((f) => (
            <article key={f.id} className="ve-card ve-box" data-feedback={f.kind}>
              <header>
                <h2 style={{ fontSize: "var(--ve-step-1)" }}>{f.first_name} · {f.title ?? "Observation"}</h2>
                <span className="ve-meta">{f.author} · {shortDate(f.created_at)}</span>
              </header>
              {f.participation && <p><span className="ve-tag">{PARTICIPATION[f.participation]}</span></p>}
              {f.mood && <p><span className="ve-tag">{MOOD[f.mood]}</span></p>}
              {f.body && <p>{f.body}</p>}
              {f.discoveries && <p><strong>Discovery: </strong>{f.discoveries}</p>}
              {f.tricky && <p><strong>Tricky: </strong>{f.tricky}</p>}
              {f.next_week && <p><strong>Wish for next week: </strong>{f.next_week}</p>}
              {f.interests && f.interests.length > 0 && <p style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{f.interests.map((t) => <span key={t} className="ve-tag ve-tag--draft">{t}</span>)}</p>}
              {f.reviewed_at ? (
                <p className="ve-staff-reply">Reviewed {shortDate(f.reviewed_at)}{f.staff_note ? `: ${f.staff_note}` : ""}</p>
              ) : (
                <form action={reviewFeedbackAction} className="ve-inline-form">
                  <input type="hidden" name="kind" value={f.kind} />
                  <input type="hidden" name="id" value={f.id} />
                  <input type="hidden" name="back" value="/admin/feedback" />
                  <div className="ve-field">
                    <label className="ve-label" htmlFor={`n-${f.id}`}>Reply to the family (optional)</label>
                    <input id={`n-${f.id}`} name="note" className="ve-input" maxLength={600} />
                  </div>
                  <button className="ve-btn ve-btn--small" type="submit">Mark reviewed</button>
                </form>
              )}
              {f.kind === "observation" && (
                <p><Link className="ve-textlink" href={`/admin/children/${f.child_id}/adapt?obs=${f.id}`}>Adapt {f.first_name}&apos;s next activity from this</Link></p>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
