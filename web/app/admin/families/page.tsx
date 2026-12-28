import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { MEMBERSHIP_STATE, MEMBERSHIP_STATE_SQL, type MembershipState } from "@/lib/admin/membership";
import { assignSelfAction, createFamilyAction } from "../actions";

export const metadata = { title: "Families" };

type Row = { id: string; name: string; plan: string | null; state: MembershipState; holder: string | null; assigned: boolean; children: number | null };

export default async function Families({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const isAdmin = s.staffRole !== "educator";
  const { rows, plans } = await asUser(asSessionUser(s), async (q) => ({
    rows: (await q.query<Row>(
      `select f.id, f.name, p.name plan, ${MEMBERSHIP_STATE_SQL} state,
              (select pr.display_name from family_members fm join profiles pr on pr.id = fm.user_id
                where fm.family_id = f.id and fm.role = 'account_holder') holder,
              staff_family(f.id) assigned,
              case when staff_family(f.id) then (select count(*)::int from children c where c.family_id = f.id) end children
       from families f
       left join family_memberships m on m.family_id = f.id
       left join membership_plans p on p.code = m.plan_code
       order by f.name`)).rows,
    plans: (await q.query<{ code: string; name: string }>("select code, name from membership_plans order by price_cents")).rows,
  }));

  return (
    <>
      <div className="ve-page-head">
        <div>
          <h1>Families</h1>
          <p className="ve-muted">You can open a family&apos;s records only when you&apos;re assigned to it. Assignments are recorded in the audit history.</p>
        </div>
      </div>
      <Flash {...sp} />
      <div className="ve-stack">
        <section className="ve-card ve-box" aria-labelledby="dir-h">
          <h2 id="dir-h" className="ve-sr-only">All families</h2>
          {rows.length === 0 ? <p className="ve-empty">No families yet.</p> : (
            <table className="ve-table">
              <thead><tr><th>Family</th><th>Account holder</th><th>Membership</th><th>Children</th><th>Your access</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td data-label="Family">{r.assigned ? <Link className="ve-textlink" href={`/admin/families/${r.id}`}>{r.name}</Link> : <strong>{r.name}</strong>}</td>
                    <td data-label="Account holder">{r.holder ?? <span className="ve-muted">Not yet invited</span>}</td>
                    <td data-label="Membership">{r.plan ? <>{r.plan} <span className={`ve-tag${MEMBERSHIP_STATE[r.state].tag}`}>{MEMBERSHIP_STATE[r.state].label}</span></> : "None"}</td>
                    <td data-label="Children">{r.children ?? <span className="ve-muted">Hidden</span>}</td>
                    <td data-label="Your access">
                      {r.assigned ? <span className="ve-tag">Assigned</span> : isAdmin ? (
                        <form action={assignSelfAction} className="ve-inline-form">
                          <input type="hidden" name="family_id" value={r.id} />
                          <label className="ve-sr-only" htmlFor={`reason-${r.id}`}>Reason for access</label>
                          <input id={`reason-${r.id}`} name="reason" className="ve-input" required minLength={5} placeholder="Reason, e.g. onboarding call" style={{ minHeight: 40 }} />
                          <Submit className="ve-btn ve-btn--small ve-btn--secondary">Assign me</Submit>
                        </form>
                      ) : <span className="ve-muted">Ask an admin</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {isAdmin && (
          <section className="ve-card ve-box" aria-labelledby="new-h">
            <h2 id="new-h">Create a family</h2>
            <p className="ve-muted">Use fictional details only until privacy, consent and production security have been reviewed. You&apos;ll be assigned to the new family automatically.</p>
            <form action={createFamilyAction} className="ve-inline-form">
              <div className="ve-field">
                <label className="ve-label" htmlFor="fam-name">Family name</label>
                <input id="fam-name" name="name" className="ve-input" required minLength={2} maxLength={80} placeholder="e.g. Thistlewood family" />
              </div>
              <div className="ve-field">
                <label className="ve-label" htmlFor="fam-plan">Membership (proposed, unconfirmed)</label>
                <select id="fam-plan" name="plan" className="ve-select">
                  {plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
                </select>
              </div>
              <Submit className="ve-btn">Create family</Submit>
            </form>
          </section>
        )}
      </div>
    </>
  );
}
