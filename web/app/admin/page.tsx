import Link from "next/link";
import { DeptIcon } from "@/components/admin/DeptIcon";
import { DashboardScene } from "@/components/admin/DashboardScene";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import type { DeptKey } from "@/lib/admin/departments";
import { MEMBERSHIP_STATE_SQL } from "@/lib/admin/membership";
import { INQUIRY_STATUS } from "@/lib/inquiry";
import { addDays, longDate, mondayOf, shortDate, todayISO } from "@/lib/lesson";
import { describe, recentAudit } from "@/lib/ops";

export const metadata = { title: "Today" };

type Child = { id: string; first_name: string; family_id: string; family: string; now_id: string | null; now_status: string | null; next_id: string | null; next_status: string | null };
type Task = { dept: DeptKey; n: number; one: string; many: string; href: string; urgent?: boolean };

const one = async (q: { query<T>(sql: string, p?: unknown[]): Promise<{ rows: T[] }> }, sql: string, p?: unknown[]) =>
  Number((await q.query<{ n: number }>(sql, p)).rows[0].n);

/* The first page of the day: what needs someone, this week and next for every
   child, and (for owners and admins) how enrollment is moving. */
export default async function AdminHome() {
  const s = await requireStaff();
  const admin = s.staffRole === "owner" || s.staffRole === "admin";
  const today = todayISO();
  const week = mondayOf(today);
  const d = await asUser(asSessionUser(s), async (q) => {
    const technical = (await q.query<{ t: boolean }>("select is_technical() t")).rows[0]?.t ?? false;
    const support = technical ? await one(q, "select count(*)::int n from support_requests where status <> 'resolved'") : 0;
    if (technical && !admin) return { techOnly: true as const, support };
    return {
      techOnly: false as const, support,
      children: (await q.query<Child>(
        `select c.id, c.first_name, f.id family_id, f.name family, a.id now_id, a.status::text now_status, b.id next_id, b.status::text next_status
         from children c join families f on f.id = c.family_id
         left join weekly_plans a on a.child_id = c.id and a.week_start = $1::date
         left join weekly_plans b on b.child_id = c.id and b.week_start = $2::date
         where staff_family(c.family_id) order by f.name, c.first_name`, [week, addDays(week, 7)])).rows,
      families: await one(q, "select count(*)::int n from families f where staff_family(f.id)"),
      feedback: await one(q, "select ((select count(*) from observations where reviewed_at is null) + (select count(*) from weekly_checkins where reviewed_at is null))::int n"),
      unread: await one(q, `select count(*)::int n from message_threads t where exists (select 1 from messages m where m.thread_id = t.id and m.author_id <> $1
         and m.created_at > coalesce((select last_read_at from message_reads r where r.thread_id = t.id and r.user_id = $1), '-infinity'))`, [s.userId]),
      forms: await one(q, "select count(*)::int n from form_requests where status = 'submitted'"),
      overdue: await one(q, "select count(*)::int n from form_requests where status in ('open', 'draft', 'returned') and due_on < $1::date", [today]),
      tour: await one(q, "select count(*)::int n from staff_onboarding where user_id = auth.uid()"),
      pipeline: admin ? (await q.query<{ status: string; n: number }>("select status, count(*)::int n from inquiries group by status")).rows : [],
      billing: admin ? await one(q, `select count(*)::int n from (select ${MEMBERSHIP_STATE_SQL} st from family_memberships m) x where st in ('grace', 'lapsed')`) : 0,
      samples: admin ? await one(q, "select ((select count(*) from master_resources where sample and status <> 'archived') + (select count(*) from form_templates where sample and status <> 'archived'))::int n") : 0,
      recent: admin ? await recentAudit(q, 40, { peopleOnly: true }) : [],
    };
  });

  const first = s.displayName?.split(" ")[0] ?? "there";
  const supportTask: Task = { dept: "settings", n: d.support, one: "technical help request is open", many: "technical help requests are open", href: "/admin/technical#support" };
  const next = d.techOnly ? [] : d.children.filter((c) => c.next_status !== "published");
  const tasks: Task[] = d.techOnly ? [supportTask] : [
    ...(admin ? [{ dept: "families" as const, n: d.pipeline.find((p) => p.status === "new")?.n ?? 0, one: "new family is waiting for a reply", many: "new families are waiting for a reply", href: "/admin/inquiries?status=new", urgent: true }] : []),
    { dept: "communication", n: d.unread, one: "conversation has new messages", many: "conversations have new messages", href: "/admin/messages", urgent: true },
    { dept: "communication", n: d.feedback, one: "note from a caregiver to review", many: "notes from caregivers to review", href: "/admin/feedback" },
    { dept: "forms", n: d.forms, one: "form is ready to review", many: "forms are ready to review", href: "/admin/forms" },
    { dept: "forms", n: d.overdue, one: "form is overdue from a family", many: "forms are overdue from families", href: "/admin/forms#wait-h" },
    { dept: "learning", n: next.length, one: "child has no published plan for next week", many: "children have no published plan for next week", href: "/admin/plans" },
    ...(admin ? [
      { dept: "memberships" as const, n: d.billing, one: "membership has a payment problem", many: "memberships have a payment problem", href: "/admin/memberships?show=attention" },
      supportTask,
    ] : []),
  ];
  const open = tasks.filter((t) => t.n > 0);
  const total = open.reduce((n, t) => n + t.n, 0);

  return (
    <>
      <section className="ve-welcome" aria-labelledby="hello">
        <DashboardScene />
        <div>
          <p>{longDate(today)}</p>
          <h1 id="hello">Hello, {first}</h1>
          <p>{total === 0 ? "Everything is up to date. Nothing needs you right now." : `${total} thing${total === 1 ? " needs" : "s need"} someone today.`}</p>
        </div>
      </section>

      {!d.techOnly && d.tour === 0 && (
        <div className="ve-notice" role="note" data-testid="tour-prompt">
          <p><strong>New here?</strong> A ten-step tour with fictional families shows where everything is. <Link className="ve-textlink" href="/admin/help#tour">Take the tour</Link></p>
        </div>
      )}

      <div className="ve-dash">
        <section className="ve-card ve-box" aria-labelledby="todo-h">
          <h2 id="todo-h">Needs you</h2>
          {open.length === 0 ? <p className="ve-empty">All clear. New messages, forms and inquiries will appear here.</p> : (
            <ul className="ve-todo" data-testid="needs-you">
              {open.map((t) => (
                <li key={t.many}>
                  <Link href={t.href} className={t.urgent ? "is-urgent" : undefined}>
                    <DeptIcon dept={t.dept} size={34} />
                    <span><b>{t.n}</b> {t.n === 1 ? t.one : t.many}</span>
                    <Arrow />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {!d.techOnly && admin && d.samples > 0 && (
            <p className="ve-meta">Before launch: {d.samples} sample item{d.samples === 1 ? " is" : "s are"} waiting for your decision in <Link className="ve-textlink" href="/admin/content">Content review</Link>.</p>
          )}
        </section>

        {d.techOnly ? (
          <section className="ve-card ve-box" aria-labelledby="tech-h">
            <h2 id="tech-h">Technical administration</h2>
            <p className="ve-muted">You look after the platform: health, launch readiness, storage and technical help requests. Family records and business figures stay with Bianca and Alex.</p>
            <p><Link className="ve-btn" href="/admin/technical">Open Health and support</Link></p>
          </section>
        ) : (
          <section className="ve-card ve-box" aria-labelledby="plans-h">
            <header><h2 id="plans-h">This week and next</h2><Link className="ve-textlink" href="/admin/plans">Weekly planner</Link></header>
            {d.children.length === 0 ? (
              <p className="ve-empty">{d.families === 0
                ? <>You aren&apos;t assigned to any families yet. {admin ? <>Open <Link className="ve-textlink" href="/admin/families">Families</Link> and choose Assign me, with a short reason.</> : "Ask an owner or admin to assign you."}</>
                : "Your families don't have children added yet. Add one from the family's page."}</p>
            ) : (
              <table className="ve-table ve-weeks">
                <thead><tr><th scope="col">Child</th><th scope="col">{shortDate(week)}</th><th scope="col">{shortDate(addDays(week, 7))}</th></tr></thead>
                <tbody>
                  {d.children.slice(0, 8).map((c) => (
                    <tr key={c.id}>
                      <th scope="row"><Link className="ve-textlink" href={`/admin/children/${c.id}`}>{c.first_name}</Link> <span className="ve-meta">{c.family}</span></th>
                      <td data-label="This week"><Week id={c.now_id} status={c.now_status} /></td>
                      <td data-label="Next week"><Week id={c.next_id} status={c.next_status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {d.children.length > 8 && <p className="ve-meta">And {d.children.length - 8} more in the planner.</p>}
          </section>
        )}
      </div>

      {!d.techOnly && admin && (
        <div className="ve-dash">
          <section className="ve-card ve-box" aria-labelledby="pipe-h">
            <header><h2 id="pipe-h">Enrollment</h2><Link className="ve-textlink" href="/admin/inquiries">All inquiries</Link></header>
            <Pipeline rows={d.pipeline} />
          </section>
          <section className="ve-card ve-box" aria-labelledby="rec-h">
            <header><h2 id="rec-h">Lately</h2><Link className="ve-textlink" href="/admin/operations/activity">Activity history</Link></header>
            {d.recent.length === 0 ? <p className="ve-empty">Changes made by the team and families appear here.</p> : (
              <ul className="ve-lately">
                {[...new Map(d.recent.map((a) => [describe(a), a])).entries()].slice(0, 6).map(([text, a]) => (
                  <li key={a.id}><span>{text}</span><span className="ve-meta">{shortDate(a.at)}</span></li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {!d.techOnly && (
        <nav className="ve-quick" aria-label="Quick actions">
          <h2>Start something</h2>
          <ul>
            <li><Link href="/admin/library/new"><DeptIcon dept="learning" /> Write an activity</Link></li>
            <li><Link href="/admin/resources/new?collection=around_the_table"><DeptIcon dept="resources" /> Add a family resource</Link></li>
            {admin && <li><Link href="/admin/families#new-h"><DeptIcon dept="families" /> Create a family</Link></li>}
            {admin && <li><Link href="/admin/forms/templates/new"><DeptIcon dept="forms" /> Build a form</Link></li>}
          </ul>
        </nav>
      )}
    </>
  );
}

const Arrow = () => <svg viewBox="0 0 24 24" className="go" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>;

function Week({ id, status }: { id: string | null; status: string | null }) {
  if (!id) return <span className="ve-meta">Not planned</span>;
  return <Link className={`ve-tag${status === "published" ? " ve-tag--forest" : " ve-tag--draft"}`} href={`/admin/plans/${id}`}>{status === "published" ? "Published" : "Draft"}</Link>;
}

/** Families at each step from inquiry to enrolled. Bars share one scale; every bar carries its number. */
function Pipeline({ rows }: { rows: { status: string; n: number }[] }) {
  const steps = ["new", "contacted", "approved", "invited", "enrolled"].map((k) => ({ k, n: rows.find((r) => r.status === k)?.n ?? 0 }));
  const max = Math.max(1, ...steps.map((x) => x.n));
  return (
    <ol className="ve-steps-chart">
      {steps.map((x) => (
        <li key={x.k}>
          <Link href={`/admin/inquiries?status=${x.k}`}>
            <span className="name">{INQUIRY_STATUS[x.k]}</span>
            <span className="track" aria-hidden="true"><span style={{ width: `${(x.n / max) * 100}%` }} /></span>
            <b>{x.n}</b>
          </Link>
        </li>
      ))}
    </ol>
  );
}
