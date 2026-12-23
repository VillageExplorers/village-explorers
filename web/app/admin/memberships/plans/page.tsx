import { notFound } from "next/navigation";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { dollars, NO_GUARANTEE, PROVISIONAL_PRICES } from "@/lib/billing";

export const metadata = { title: "Plans and prices" };

type Plan = { code: string; name: string; price_cents: number; interval: string; confirmed: boolean; entitlements: Record<string, number | boolean>; families: number };

const INCLUDES: [string, string][] = [
  ["weekly_plans", "Weekly plans"], ["family_resources", "Family resources"], ["printables", "Printables"], ["personal_adaptations", "Personalized planning"],
];

/* What each plan includes, exactly as the software enforces it, beside whether
   Bianca and Alex have approved it. Read only until they decide. */
export default async function Plans() {
  const s = await requireStaff();
  if (!(s.staffRole === "owner" || s.staffRole === "admin")) notFound();
  const plans = await asUser(asSessionUser(s), async (q) => (await q.query<Plan>(
    `select p.code, p.name, p.price_cents, p.interval, p.confirmed, p.entitlements,
            (select count(*)::int from family_memberships m where m.plan_code = p.code and m.status <> 'canceled') families
     from membership_plans p order by p.price_cents`)).rows);
  const waiting = plans.filter((p) => !p.confirmed).length;

  return (
    <>
      <div className="ve-page-head">
        <div>
          <h1>Plans and prices</h1>
          <p className="ve-muted">What each plan includes, as the portal enforces it today.</p>
        </div>
      </div>
      {waiting > 0 && (
        <div className="ve-notice" role="note">
          <p><strong>Waiting for Bianca and Alex.</strong> {waiting === plans.length ? "None of these plans is" : `${waiting} of these plans ${waiting === 1 ? "isn't" : "aren't"}`} approved yet. Names, prices and what&apos;s included are proposals, they aren&apos;t shown on the website, and nobody is charged.</p>
        </div>
      )}
      <ul className="ve-plans" data-testid="plans">
        {plans.map((p) => (
          <li key={p.code} className="ve-card ve-box">
            <header><h2>{p.name}</h2><span className={`ve-tag${p.confirmed ? " ve-tag--forest" : " ve-tag--draft"}`}>{p.confirmed ? "Approved" : "Proposed"}</span></header>
            <p className="ve-plan-price"><b>{dollars(p.price_cents)}</b> a {p.interval}</p>
            {PROVISIONAL_PRICES[p.code] && <p className="ve-muted">{PROVISIONAL_PRICES[p.code].includes}</p>}
            <ul className="ve-includes">
              <li className="yes">Up to {String(p.entitlements.max_children)} {p.entitlements.max_children === 1 ? "child" : "children"}</li>
              <li className="yes">Up to {String(p.entitlements.max_caregivers)} caregivers</li>
              {INCLUDES.map(([k, label]) => <li key={k} className={p.entitlements[k] ? "yes" : "no"}><span className="ve-sr-only">{p.entitlements[k] ? "Included: " : "Not included: "}</span>{label}</li>)}
            </ul>
            <p className="ve-meta">{p.families} {p.families === 1 ? "family" : "families"} on this plan</p>
          </li>
        ))}
      </ul>
      <section className="ve-card ve-box">
        <h2>Shown wherever a family sees a price</h2>
        <p className="ve-muted">{NO_GUARANTEE}</p>
      </section>
    </>
  );
}
