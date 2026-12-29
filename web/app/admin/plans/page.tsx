import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { addDays, ageFrom, mondayOf, shortDate, todayISO } from "@/lib/lesson";
import { createPlanAction } from "../actions";

export const metadata = { title: "Weekly planner" };

type Child = { id: string; first_name: string; birth_month: string | null; family: string };
type Plan = { id: string; child_id: string; week_start: string; status: string; items: number; done: number };

/* Every child you plan for, one row each, with the weeks side by side: what is
   published, what is still a draft, and where nothing is planned yet. */
export default async function Planner({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const monday = mondayOf(todayISO());
  const weeks = [-7, 0, 7, 14].map((n) => addDays(monday, n));
  const names = ["Last week", "This week", "Next week", "In two weeks"];
  const { children, plans } = await asUser(asSessionUser(s), async (q) => ({
    children: (await q.query<Child>(
      `select c.id, c.first_name, c.birth_month::text, f.name family from children c join families f on f.id = c.family_id
       where staff_family(c.family_id) order by f.name, c.first_name`)).rows,
    plans: (await q.query<Plan>(
      `select p.id, p.child_id, p.week_start::text, p.status::text,
              (select count(*)::int from plan_items i where i.plan_id = p.id) items,
              (select count(distinct a.plan_item_id)::int from activity_completions a join plan_items i on i.id = a.plan_item_id where i.plan_id = p.id) done
       from weekly_plans p where p.week_start between $1::date and $2::date`, [weeks[0], weeks[3]])).rows,
  }));
  const at = (child: string, week: string) => plans.find((p) => p.child_id === child && p.week_start === week);
  const ready = children.filter((c) => at(c.id, weeks[2])?.status === "published").length;

  return (
    <>
      <div className="ve-page-head">
        <div>
          <h1>Weekly planner</h1>
          <p className="ve-muted">{children.length === 0 ? "The children in your families, week by week."
            : `${ready} of ${children.length} children have next week ready. Open a week to add activities, then publish it.`}</p>
        </div>
        <Link className="ve-btn ve-btn--secondary" href="/admin/library">Learning library</Link>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      {children.length === 0 ? (
        <p className="ve-empty">You aren&apos;t assigned to a family with children yet. Open <Link className="ve-textlink" href="/admin/families">Families</Link> to be assigned to one.</p>
      ) : (
        <section className="ve-card ve-box" aria-label="Weeks by child">
          <table className="ve-table ve-planner" data-testid="planner">
            <thead><tr><th scope="col">Child</th>{weeks.map((w, i) => <th scope="col" key={w} className={i === 1 ? "is-now" : undefined}>{names[i]}<span>{shortDate(w)}</span></th>)}</tr></thead>
            <tbody>
              {children.map((c) => (
                <tr key={c.id}>
                  <th scope="row">
                    <span className="ve-avatar" aria-hidden="true">{c.first_name[0]}</span>
                    <span><Link className="ve-textlink" href={`/admin/children/${c.id}`}>{c.first_name}</Link>
                      <span className="ve-meta">{ageFrom(c.birth_month) !== null ? `Age ${ageFrom(c.birth_month)} · ` : ""}{c.family}</span></span>
                  </th>
                  {weeks.map((w, i) => {
                    const p = at(c.id, w);
                    return (
                      <td key={w} data-label={names[i]} className={i === 1 ? "is-now" : undefined}>
                        {p ? (
                          <Link className={`ve-week-cell is-${p.status}`} href={`/admin/plans/${p.id}`} aria-label={`${c.first_name}, ${names[i].toLowerCase()}: ${p.status}`}>
                            <strong>{p.status === "published" ? "Published" : p.status === "draft" ? "Draft" : "Archived"}</strong>
                            <span>{p.items} {p.items === 1 ? "activity" : "activities"}{p.status === "published" && i < 2 ? ` · ${p.done} done` : ""}</span>
                          </Link>
                        ) : i === 0 ? <span className="ve-meta">Not planned</span> : (
                          <form action={createPlanAction}>
                            <input type="hidden" name="child_id" value={c.id} /><input type="hidden" name="week_start" value={w} />
                            <Submit className="ve-week-cell is-empty" aria-label={`Plan ${names[i].toLowerCase()} for ${c.first_name}`}><strong>+ Plan it</strong></Submit>
                          </form>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
