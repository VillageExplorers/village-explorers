import Link from "next/link";
import { notFound } from "next/navigation";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { dollars } from "@/lib/billing";
import { shortDate } from "@/lib/lesson";
import { MEMBERSHIP_STATE, MEMBERSHIP_STATE_SQL, type MembershipState } from "@/lib/admin/membership";

export const metadata = { title: "Memberships" };

type Row = { id: string; name: string; assigned: boolean; plan: string | null; price: number | null; state: MembershipState; ends: string | null; grace: string | null };
type Event = { id: string; family: string; kind: string; amount: number | null; at: string };

const EVENT: Record<string, string> = {
  subscription_started: "Membership started", payment_succeeded: "Payment received", payment_failed: "Payment didn't go through",
  payment_recovered: "Overdue payment received", plan_changed: "Plan changed", cancellation_requested: "Renewal stopped",
  cancellation_withdrawn: "Renewal turned back on", canceled: "Membership ended", refund: "Refund",
};
const FILTERS: { key: string; label: string; states: MembershipState[] | null }[] = [
  { key: "", label: "Everyone", states: null },
  { key: "attention", label: "Needs attention", states: ["grace", "lapsed", "ending", "none"] },
  { key: "current", label: "Active and trial", states: ["active", "trialing"] },
];

/* Memberships across every family. Owners and admins only: names, plans and
   test payments, never a child's record. */
export default async function Memberships({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (!(s.staffRole === "owner" || s.staffRole === "admin")) notFound();
  const { rows, events } = await asUser(asSessionUser(s), async (q) => ({
    rows: (await q.query<Row>(
      `select f.id, f.name, staff_family(f.id) assigned, p.name plan, p.price_cents price, ${MEMBERSHIP_STATE_SQL} state,
              m.current_period_end::text ends, m.grace_until::text grace
       from families f left join family_memberships m on m.family_id = f.id left join membership_plans p on p.code = m.plan_code
       order by f.name`)).rows,
    events: (await q.query<Event>(
      `select b.id, f.name family, b.kind, b.amount_cents amount, b.occurred_at::text at
       from billing_events b join families f on f.id = b.family_id order by b.occurred_at desc limit 12`)).rows,
  }));
  const count = (...st: MembershipState[]) => rows.filter((r) => st.includes(r.state)).length;
  const expected = rows.filter((r) => r.state === "active" || r.state === "grace").reduce((n, r) => n + (r.price ?? 0), 0);
  const filter = FILTERS.find((f) => f.key === (sp.show ?? "")) ?? FILTERS[0];
  const shown = filter.states ? rows.filter((r) => filter.states!.includes(r.state)) : rows;

  return (
    <>
      <div className="ve-page-head">
        <div>
          <h1>Memberships</h1>
          <p className="ve-muted">Every family&apos;s plan and where it stands. Payments are in test mode: no card is charged, and prices are proposals until you approve them.</p>
        </div>
      </div>
      <div className="ve-stats ve-stats--row">
        <div className="ve-stat"><b>{count("active")}</b><span>Active</span></div>
        <div className="ve-stat"><b>{count("trialing")}</b><span>On a trial</span></div>
        <div className="ve-stat"><b>{count("grace", "lapsed")}</b><span>Payment overdue or lapsed</span></div>
        <div className="ve-stat"><b>{count("ending")}</b><span>Ending soon</span></div>
        <div className="ve-stat"><b>{dollars(expected)}</b><span>A month at the proposed prices (test)</span></div>
      </div>
      <nav className="ve-tabs" aria-label="Show">
        {FILTERS.map((f) => (
          <Link key={f.key} href={f.key ? `/admin/memberships?show=${f.key}` : "/admin/memberships"} aria-current={f.key === filter.key ? "page" : undefined}>
            {f.label} <span className="ve-meta">{f.states ? count(...f.states) : rows.length}</span>
          </Link>
        ))}
      </nav>
      <div className="ve-stack">
        <section className="ve-card ve-box" aria-label="Families and their plans">
          {shown.length === 0 ? <p className="ve-empty">No families here.</p> : (
            <table className="ve-table" data-testid="memberships">
              <thead><tr><th scope="col">Family</th><th scope="col">Plan</th><th scope="col">Status</th><th scope="col">Next date</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">{r.assigned ? <Link className="ve-textlink" href={`/admin/families/${r.id}#membership`}>{r.name}</Link> : r.name}</th>
                    <td data-label="Plan">{r.plan ?? "None"}</td>
                    <td data-label="Status"><span className={`ve-tag${MEMBERSHIP_STATE[r.state].tag}`}>{MEMBERSHIP_STATE[r.state].label}</span><span className="ve-meta">{MEMBERSHIP_STATE[r.state].help}</span></td>
                    <td data-label="Next date">{r.state === "grace" && r.grace ? `Fix by ${shortDate(r.grace)}`
                      : r.ends && r.state === "ending" ? `Ends ${shortDate(r.ends)}`
                      : r.ends && r.state === "active" ? `Renews ${shortDate(r.ends)}`
                      : r.ends && r.state === "trialing" ? `Trial ends ${shortDate(r.ends)}` : "Not set"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="ve-meta">To change a family&apos;s membership or record a test payment, open the family. You need to be assigned to it first.</p>
        </section>
        <section className="ve-card ve-box" aria-labelledby="ev-h">
          <header><h2 id="ev-h">Recent billing activity</h2><span className="ve-tag ve-tag--draft">Test mode</span></header>
          {events.length === 0 ? <p className="ve-empty">No test payments recorded yet.</p> : (
            <ul className="ve-list" data-testid="billing-activity">
              {events.map((e) => (
                <li key={e.id} className="ve-row"><span><strong>{EVENT[e.kind] ?? e.kind}</strong> · {e.family}</span><span className="ve-meta">{e.amount != null ? `${dollars(e.amount)} · ` : ""}{shortDate(e.at)}</span></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
