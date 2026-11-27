import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { shortDate } from "@/lib/lesson";
import { databaseChecks, describe, dollars, recentAudit, settingsChecks, type Check, type Health } from "@/lib/ops";
import { updateCostAction } from "../comms-actions";

export const metadata = { title: "Operations" };

type Summary = Record<string, number> & { sign_ins_by_day: { day: string; count: number }[] };
type Cost = { id: string; service: string; purpose: string; plan: string; monthly_cents: number; launch_estimate_cents: number; status: string; owner_note: string; updated_at: string };

const COST_STATUS: Record<string, string> = { not_created: "Not set up", free_tier: "Free plan", active: "Paid", cancelled: "Cancelled" };
const ICON = { ok: "✓", warn: "!", bad: "✕" };

function Checks({ items }: { items: Check[] }) {
  return (
    <ul className="ve-health">
      {items.map((c) => (
        <li key={c.label} className={c.level}>
          <span className="dot" aria-hidden="true">{ICON[c.level]}</span>
          <span><span className="ve-sr-only">{c.level === "ok" ? "Good: " : c.level === "warn" ? "Note: " : "Problem: "}</span>{c.label}{c.detail ? <span className="ve-meta" style={{ display: "block" }}>{c.detail}</span> : null}</span>
        </li>
      ))}
    </ul>
  );
}

/* For Bianca and Alex: is the platform healthy, what does it cost, who is
   using it, and what has the team changed. Counts only; no children's records. */
export default async function Operations({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (s.staffRole === "educator") notFound();
  const started = Date.now();
  const d = await asUser(asSessionUser(s), async (q) => {
    const health = (await q.query<{ h: Health }>("select ops_health() h")).rows[0].h;
    const latency = Date.now() - started;
    const summary = (await q.query<{ s: Summary }>("select ops_summary() s")).rows[0].s;
    const costs = (await q.query<Cost>("select id, service, purpose, plan, monthly_cents, launch_estimate_cents, status, owner_note, updated_at::text from operating_costs order by service")).rows;
    const audit = await recentAudit(q, 40);
    return { health, latency, summary, costs, audit };
  });
  const checks = [...settingsChecks(), ...databaseChecks(d.health, d.latency)];
  const problems = checks.filter((c) => c.level === "bad").length;
  const monthly = d.costs.reduce((n, c) => n + c.monthly_cents, 0);
  const launch = d.costs.reduce((n, c) => n + c.launch_estimate_cents, 0);
  const max = Math.max(1, ...d.summary.sign_ins_by_day.map((x) => x.count));
  const n = d.summary;

  return (
    <>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">For Bianca and Alex</p>
          <h1>Operations</h1>
          <p className="ve-muted">Platform health, running costs, how families are using it, and what the team has changed.</p>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-stack">
        <div className="ve-stats">
          <div className="ve-stat"><b>{problems === 0 ? "Healthy" : `${problems} problem${problems === 1 ? "" : "s"}`}</b><span>Platform status</span></div>
          <div className="ve-stat"><b>{dollars(monthly)}</b><span>Spending per month now</span></div>
          <div className="ve-stat"><b>{n.signed_in_7d}</b><span>People signed in this week</span></div>
          <div className="ve-stat"><b>{n.activities_completed_7d}</b><span>Activities completed this week</span></div>
        </div>

        <div className="ve-grid">
          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="health-h">
            <h2 id="health-h">Health</h2>
            <Checks items={checks} />
          </section>

          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="use-h">
            <h2 id="use-h">Who is using it</h2>
            <dl className="ve-dl">
              <div><dt>Families</dt><dd>{n.families} ({n.families_active} with an active or trial membership)</dd></div>
              <div><dt>Children</dt><dd>{n.children}</dd></div>
              <div><dt>Parents and caregivers</dt><dd>{n.adults}</dd></div>
              <div><dt>Signed in, last 30 days</dt><dd>{n.signed_in_30d}</dd></div>
              <div><dt>This week</dt><dd>{n.observations_7d} observations · {n.checkins_7d} check-ins · {n.messages_7d} messages</dd></div>
              <div><dt>Waiting on the team</dt><dd>{n.feedback_waiting} notes to review · {n.forms_to_review} forms · {n.inquiries_new} new inquiries</dd></div>
              <div><dt>Waiting on families</dt><dd>{n.forms_open} forms · {n.invitations_pending} invitations not yet accepted</dd></div>
              <div><dt>Deletion requests</dt><dd>{n.deletions_pending}</dd></div>
              <div><dt>Team accounts</dt><dd>{n.staff}{n.staff_without_mfa ? ` (${n.staff_without_mfa} still need two-step sign-in)` : ", all with two-step sign-in"}</dd></div>
            </dl>
            <figure style={{ margin: 0 }}>
              <div className="ve-bars" role="img" aria-label={`Sign-ins per day for the last 14 days: ${d.summary.sign_ins_by_day.map((x) => x.count).join(", ")}`}>
                {d.summary.sign_ins_by_day.map((x) => <span key={x.day} title={`${shortDate(x.day)}: ${x.count}`} style={{ height: `${(x.count / max) * 100}%` }} />)}
              </div>
              <figcaption className="ve-meta">Sign-ins per day, last 14 days</figcaption>
            </figure>
          </section>
        </div>

        <section className="ve-card ve-box ve-stack-sm" aria-labelledby="costs" id="costs">
          <h2>Running costs</h2>
          <p className="ve-muted">Now: <strong>{dollars(monthly)} a month</strong>. Estimated at launch: about <strong>{dollars(launch)} a month</strong> plus card fees. Check each provider&apos;s pricing before upgrading. Nothing paid is switched on without your approval.</p>
          <div className="ve-table-wrap">
            <table className="ve-table" data-testid="costs">
              <thead><tr><th scope="col">Service</th><th scope="col">What it does</th><th scope="col">Plan now</th><th scope="col">Per month now</th><th scope="col">At launch</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {d.costs.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">{c.service}</th><td>{c.purpose}</td><td>{c.plan}</td><td>{dollars(c.monthly_cents)}</td>
                    <td>{c.launch_estimate_cents ? `about ${dollars(c.launch_estimate_cents)}` : "usage-based"}</td>
                    <td><span className={`ve-tag${c.status === "not_created" ? " ve-tag--draft" : ""}`}>{COST_STATUS[c.status]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary className="ve-textlink">Update a cost</summary>
            <div className="ve-stack-sm" style={{ marginTop: "0.75rem" }}>
              {d.costs.map((c) => (
                <form key={c.id} action={updateCostAction} className="ve-inline-form" aria-label={`Update ${c.service}`}>
                  <input type="hidden" name="id" value={c.id} />
                  <strong style={{ minWidth: "6rem" }}>{c.service}</strong>
                  <div className="ve-field"><label className="ve-label" htmlFor={`p-${c.id}`}>Plan</label><input id={`p-${c.id}`} name="plan" className="ve-input" defaultValue={c.plan} maxLength={120} /></div>
                  <div className="ve-field"><label className="ve-label" htmlFor={`m-${c.id}`}>Per month ($)</label><input id={`m-${c.id}`} name="monthly" className="ve-input" inputMode="decimal" defaultValue={(c.monthly_cents / 100).toString()} style={{ width: "7rem" }} /></div>
                  <div className="ve-field"><label className="ve-label" htmlFor={`s-${c.id}`}>Status</label>
                    <select id={`s-${c.id}`} name="status" className="ve-input" defaultValue={c.status}>{Object.entries(COST_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                  <input type="hidden" name="note" value={c.owner_note} />
                  <button className="ve-btn ve-btn--small ve-btn--secondary" type="submit">Save</button>
                </form>
              ))}
            </div>
          </details>
          <ul className="ve-list">{d.costs.map((c) => <li key={c.id}><strong>{c.service}:</strong> {c.owner_note}</li>)}</ul>
        </section>

        <section className="ve-card ve-box ve-stack-sm" aria-labelledby="audit-h">
          <h2 id="audit-h">What the team and families changed</h2>
          <p className="ve-muted">The latest 40 entries from the audit history. It can&apos;t be edited or deleted. Details stay in the database; only owners and admins can see this list.</p>
          <ol className="ve-timeline" data-testid="audit">
            {d.audit.map((a) => (
              <li key={a.id}><span className="ve-meta">{shortDate(a.at)} {new Date(a.at).toISOString().slice(11, 16)} UTC</span> {describe(a)}</li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
