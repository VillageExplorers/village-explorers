import { notFound, redirect } from "next/navigation";
import { Submit } from "@/components/app/Submit";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { shortDate } from "@/lib/lesson";
import { databaseChecks, describe, dollars, recentAudit, settingsChecks, type Check, type Health } from "@/lib/ops";
import { updateCostAction } from "../comms-actions";
import { updateSupportAction } from "../resource-actions";
import Link from "next/link";
import { INQUIRY_STATUS } from "@/lib/inquiry";
import { COLLECTIONS, type Collection } from "@/lib/resources";
import { PROVISIONAL_PRICES } from "@/lib/billing";
import { SUPPORT_CATEGORY, SUPPORT_STATUS } from "@/lib/support";
import { emailReadiness } from "@/lib/notifyEmail";

type Center = {
  pipeline: Record<string, number>; pipeline_flagged: number;
  pipeline_recent: { id: string; parent_name: string; status: string; created_at: string; flagged: boolean }[];
  memberships: Record<string, number>; families_without_membership: number; plans: Record<string, number>;
  forms: Record<string, number>; forms_overdue: number; forms_oldest_waiting_days: number;
  feedback: { observations: number; checkins: number; oldest_days: number };
  content: { collection: string; published: number; draft: number; sample: number }[];
  staff: { name: string; role: string; technical: boolean; active: boolean; families: number; mfa: boolean }[];
  workload: { id: string; family: string; plan_code: string; children: number; adaptations_30d: number; plans_30d: number; minutes_30d: number; staff: number }[];
  support_open: number; billing_30d: Record<string, number>; recoveries_waiting: number;
};
type Support = { id: string; category: string; summary: string; details: string; status: string; staff_note: string; created_at: string; who: string };

/** Where a number comes from, so nobody mistakes an estimate for a measurement. */
const Source = ({ kind }: { kind: "connected" | "manual" | "unavailable" }) => (
  <span className={`ve-source ve-source--${kind}`}>{kind === "connected" ? "Connected" : kind === "manual" ? "Entered by hand" : "Not connected"}</span>
);
const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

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
  const admin = s.staffRole === "owner" || s.staffRole === "admin";
  const started = Date.now();
  const d = await asUser(asSessionUser(s), async (q) => {
    // Technical administrators see infrastructure and support, never the business or family counts.
    if (!(await q.query<{ t: boolean }>("select is_technical() t")).rows[0]?.t) return null;
    const health = (await q.query<{ h: Health & { database_bytes?: number; stored_files?: number; held_notification_emails?: number } }>("select ops_health() h")).rows[0].h;
    const latency = Date.now() - started;
    const support = (await q.query<Support>(
      `select r.id, r.category, r.summary, r.details, r.status, r.staff_note, r.created_at::text, coalesce(p.display_name, 'Someone') who
       from support_requests r left join profiles p on p.id = r.requester_id order by r.status = 'resolved', r.created_at desc limit 30`)).rows;
    if (!admin) return { health, latency, support, summary: null, costs: [], audit: [], center: null };
    const summary = (await q.query<{ s: Summary }>("select ops_summary() s")).rows[0].s;
    const costs = (await q.query<Cost>("select id, service, purpose, plan, monthly_cents, launch_estimate_cents, status, owner_note, updated_at::text from operating_costs order by service")).rows;
    const audit = await recentAudit(q, 8, { peopleOnly: true });
    const center = (await q.query<{ c: Center }>("select ops_center() c")).rows[0].c;
    return { health, latency, support, summary, costs, audit, center };
  });
  if (!d) notFound();
  // Technical staff who aren't owners or admins work from Health and support.
  if (!d.summary || !d.center) redirect("/admin/technical");
  const checks = [...settingsChecks(), ...databaseChecks(d.health, d.latency)];
  const problems = checks.filter((c) => c.level === "bad").length;
  const email = emailReadiness();
  const c = d.center;
  const monthly = d.costs.reduce((n, c) => n + c.monthly_cents, 0);
  const launch = d.costs.reduce((n, c) => n + c.launch_estimate_cents, 0);
  const max = Math.max(1, ...d.summary.sign_ins_by_day.map((x) => x.count));
  const n = d.summary;
  const stage = ["new", "contacted", "approved", "invited", "enrolled", "closed"];

  return (
    <>
      <div className="ve-page-head">
        <div>
          <h1>Business overview</h1>
          <p className="ve-muted">The business at a glance: enrollment, families, what&apos;s waiting, content, the team, planning workload, running costs and recent changes. Counts and family names only; no children&apos;s records.</p>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-stack">
        <nav className="ve-jump" aria-label="On this page">
          <a href="#pipeline">Enrollment</a><a href="#families">Families</a><a href="#waiting">Waiting</a><a href="#content">Content</a><a href="#staff">Team</a><a href="#workload">Planning time</a><a href="#costs">Costs</a>
        </nav>
        <div className="ve-stats">
          <div className="ve-stat"><b>{problems === 0 ? "Healthy" : `${problems} problem${problems === 1 ? "" : "s"}`}</b><span>Platform status</span></div>
          <div className="ve-stat"><b>{dollars(monthly)}</b><span>Spending per month now</span></div>
          <div className="ve-stat"><b>{n.signed_in_7d}</b><span>People signed in this week</span></div>
          <div className="ve-stat"><b>{n.activities_completed_7d}</b><span>Activities completed this week</span></div>
        </div>

        <section className="ve-card ve-box ve-stack-sm" aria-labelledby="pipe-h" id="pipeline">
          <header><h2 id="pipe-h">Enrollment pipeline</h2><Source kind="connected" /></header>
          <ol className="ve-pipeline" data-testid="pipeline">
            {stage.map((st) => <li key={st}><b>{c.pipeline[st] ?? 0}</b><span>{INQUIRY_STATUS[st] ?? st}</span></li>)}
          </ol>
          {c.pipeline_flagged > 0 && <p className="ve-notice" role="note">{c.pipeline_flagged} open inquir{c.pipeline_flagged === 1 ? "y looks" : "ies look"} like spam (links in the message). Check before replying.</p>}
          {c.pipeline_recent.length > 0 && (
            <ul className="ve-list">
              {c.pipeline_recent.map((i) => (
                <li key={i.id} className="ve-row"><p><Link className="ve-textlink" href={`/admin/inquiries/${i.id}`}>{i.parent_name}</Link> <span className="ve-tag">{INQUIRY_STATUS[i.status] ?? i.status}</span>{i.flagged && <span className="ve-tag ve-tag--clay" style={{ marginLeft: 4 }}>Flagged</span>}</p>
                  <p className="ve-meta">{shortDate(i.created_at)}</p></li>
              ))}
            </ul>
          )}
          {c.recoveries_waiting > 0 && <p className="ve-meta">{c.recoveries_waiting} account recover{c.recoveries_waiting === 1 ? "y is" : "ies are"} waiting for a second admin.</p>}
        </section>

        <div className="ve-grid">
          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="fam-h" id="families">
            <header><h2 id="fam-h">Active families</h2><Source kind="connected" /></header>
            <dl className="ve-dl">
              <div><dt>Active or trial</dt><dd>{(c.memberships.active ?? 0) + (c.memberships.trialing ?? 0)}</dd></div>
              <div><dt>Renewal stopped</dt><dd>{c.memberships.cancel_scheduled ?? 0}</dd></div>
              <div><dt>Payment overdue, in grace</dt><dd>{c.memberships.past_due_grace ?? 0}</dd></div>
              <div><dt>Lapsed (records kept)</dt><dd>{(c.memberships.lapsed ?? 0) + (c.memberships.canceled ?? 0)}</dd></div>
              <div><dt>No membership yet</dt><dd>{c.families_without_membership}</dd></div>
              <div><dt>By proposed plan</dt><dd>{Object.entries(c.plans).map(([k, v]) => `${PROVISIONAL_PRICES[k]?.label ?? k}: ${v}`).join(" · ") || "none"}</dd></div>
              <div><dt>Test billing events, 30 days</dt><dd>{Object.entries(c.billing_30d).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join(" · ") || "none"}</dd></div>
            </dl>
            <p className="ve-meta">Payments are in test mode; prices are provisional until you approve them.</p>
          </section>

          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="wait-h" id="waiting">
            <header><h2 id="wait-h">Waiting</h2><Source kind="connected" /></header>
            <dl className="ve-dl">
              <div><dt>Forms with families</dt><dd>{(c.forms.open ?? 0) + (c.forms.draft ?? 0)} not sent · {c.forms.returned ?? 0} sent back for changes{c.forms_overdue ? ` · ${c.forms_overdue} overdue` : ""}</dd></div>
              <div><dt>Forms to review</dt><dd>{c.forms.submitted ?? 0}</dd></div>
              <div><dt>Oldest outstanding form</dt><dd>{c.forms_oldest_waiting_days} days</dd></div>
              <div><dt>Feedback to review</dt><dd>{c.feedback.observations} notes · {c.feedback.checkins} check-ins{c.feedback.oldest_days ? ` (oldest ${c.feedback.oldest_days} days)` : ""}</dd></div>
            </dl>
            <p><Link className="ve-textlink" href="/admin/forms">Forms</Link> · <Link className="ve-textlink" href="/admin/feedback">Caregiver feedback</Link></p>
          </section>
        </div>

        <div className="ve-grid">
          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="content-h" id="content">
            <header><h2 id="content-h">Published and draft content</h2><Source kind="connected" /></header>
            <div className="ve-table-wrap"><table className="ve-table" data-testid="content-table">
              <thead><tr><th scope="col">Collection</th><th scope="col">Published</th><th scope="col">Draft</th><th scope="col">Sample</th></tr></thead>
              <tbody>{c.content.map((x) => (
                <tr key={x.collection}><th scope="row">{x.collection === "library" ? "Learning library" : COLLECTIONS[x.collection as Collection]?.title ?? x.collection}</th>
                  <td>{x.published}</td><td>{x.draft}</td><td>{x.sample}</td></tr>
              ))}</tbody>
            </table></div>
            <p><Link className="ve-textlink" href="/admin/resources">Family resources</Link> · <Link className="ve-textlink" href="/admin/library">Learning library</Link></p>
          </section>

          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="staff-h" id="staff">
            <header><h2 id="staff-h">Staff and assignments</h2><Source kind="connected" /></header>
            <div className="ve-table-wrap"><table className="ve-table" data-testid="staff-table">
              <thead><tr><th scope="col">Name</th><th scope="col">Role</th><th scope="col">Families</th><th scope="col">Two-step</th></tr></thead>
              <tbody>{c.staff.map((x) => (
                <tr key={x.name}><th scope="row">{x.name}{!x.active ? " (inactive)" : ""}</th>
                  <td>{x.role}{x.technical ? " · technical" : ""}</td><td>{x.families}</td><td>{x.mfa ? "On" : "Not set up"}</td></tr>
              ))}</tbody>
            </table></div>
            <p className="ve-meta">Company ownership and technical administration don&apos;t open family records: staff see a family only through a recorded assignment, with two-step sign-in.</p>
          </section>
        </div>

        <section className="ve-card ve-box ve-stack-sm" aria-labelledby="work-h" id="workload">
          <header><h2 id="work-h">Personalized planning workload</h2><Source kind="connected" /></header>
          <p className="ve-muted">Families on a plan with personalized planning. Time is what the team logs on each family&apos;s page.</p>
          {c.workload.length === 0 ? <p className="ve-empty">No families on personalized planning yet.</p> : (
            <div className="ve-table-wrap"><table className="ve-table" data-testid="workload">
              <thead><tr><th scope="col">Family</th><th scope="col">Children</th><th scope="col">Personal versions, 30 days</th><th scope="col">Plans published, 30 days</th><th scope="col">Time logged, 30 days</th><th scope="col">Staff</th></tr></thead>
              <tbody>{c.workload.map((w) => (
                <tr key={w.id}><th scope="row"><Link className="ve-textlink" href={`/admin/families/${w.id}#planning-time`}>{w.family}</Link></th>
                  <td>{w.children}</td><td>{w.adaptations_30d}</td><td>{w.plans_30d}</td><td>{w.minutes_30d} min</td><td>{w.staff}</td></tr>
              ))}</tbody>
            </table></div>
          )}
        </section>

        <div className="ve-grid">
          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="health-h">
            <header><h2 id="health-h">Platform</h2><Source kind="connected" /></header>
            <p>{problems === 0 ? "Everything is working." : `${problems} problem${problems === 1 ? "" : "s"} need${problems === 1 ? "s" : ""} technical attention.`} {c.support_open ? `${c.support_open} technical help request${c.support_open === 1 ? " is" : "s are"} open.` : ""}</p>
            <p className="ve-meta">Health, usage, launch readiness and support requests are on the technical side, kept apart from family work.</p>
            <p><Link className="ve-btn ve-btn--small ve-btn--secondary" href="/admin/technical">Open Health and support</Link></p>
          </section>

          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="use-h">
            <header><h2 id="use-h">Who is using it</h2><Source kind="connected" /></header>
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
          <header><h2>Infrastructure expenses</h2><Source kind="manual" /></header>
          <p className="ve-meta">Entered by hand from each provider&apos;s plan. Billing from Supabase, Vercel and others isn&apos;t connected, so these are not measured charges.</p>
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
                  <Submit className="ve-btn ve-btn--small ve-btn--secondary">Save</Submit>
                </form>
              ))}
            </div>
          </details>
          <ul className="ve-list">{d.costs.map((c) => <li key={c.id}><strong>{c.service}:</strong> {c.owner_note}</li>)}</ul>
        </section>

        <section className="ve-card ve-box ve-stack-sm" aria-labelledby="audit-h">
          <header><h2 id="audit-h">What the team and families changed</h2><Link className="ve-textlink" href="/admin/operations/activity">Activity history</Link></header>
          <ol className="ve-audit">
            {d.audit.map((a) => <li key={a.id}><time>{shortDate(a.at)}</time><span>{describe(a)}</span></li>)}
          </ol>
        </section>
      </div>
    </>
  );
}
