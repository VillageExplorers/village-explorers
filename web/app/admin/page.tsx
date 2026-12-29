import Link from "next/link";
import { redirect } from "next/navigation";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { mondayOf, shortDate, todayISO } from "@/lib/lesson";

export const metadata = { title: "Today" };

export default async function AdminHome() {
  const s = await requireStaff();
  if (s.technical) redirect("/admin/technical");
  const week = mondayOf(todayISO());
  const data = await asUser(asSessionUser(s), async (q) => {
    const families = (await q.query<{ id: string; name: string; children: number }>(
      `select f.id, f.name, (select count(*)::int from children c where c.family_id = f.id) children
       from families f join staff_assignments a on a.family_id = f.id and a.staff_id = $1 and a.ended_at is null
       order by f.name`, [s.userId])).rows;
    const toReview = (await q.query<{ n: number }>(
      `select ((select count(*) from observations where reviewed_at is null) + (select count(*) from weekly_checkins where reviewed_at is null))::int n`)).rows[0].n;
    const plans = (await q.query<{ id: string; first_name: string; week_start: string; status: string; items: number }>(
      `select p.id, c.first_name, p.week_start::text, p.status, (select count(*)::int from plan_items i where i.plan_id = p.id) items
       from weekly_plans p join children c on c.id = p.child_id
       where p.week_start >= $1::date order by p.week_start, c.first_name limit 12`, [week])).rows;
    const drafts = (await q.query<{ n: number }>("select count(*)::int n from master_resources where status = 'draft'")).rows[0].n;
    const unread = (await q.query<{ n: number }>(
      `select count(*)::int n from message_threads t where exists (select 1 from messages m where m.thread_id = t.id and m.author_id <> $1
         and m.created_at > coalesce((select last_read_at from message_reads r where r.thread_id = t.id and r.user_id = $1), '-infinity'))`,
      [s.userId])).rows[0].n;
    const formsToReview = (await q.query<{ n: number }>("select count(*)::int n from form_requests where status = 'submitted'")).rows[0].n;
    const inquiries = (await q.query<{ n: number }>("select count(*)::int n from inquiries where status = 'new'")).rows[0].n;
    const samples = (await q.query<{ n: number }>(
      "select ((select count(*) from master_resources where sample and status <> 'archived') + (select count(*) from form_templates where sample and status <> 'archived'))::int n")).rows[0].n;
    const tourDone = (await q.query<{ n: number }>("select count(*)::int n from staff_onboarding where user_id = auth.uid()")).rows[0].n;
    return { families, toReview, plans, drafts, unread, formsToReview, inquiries, samples, tourDone };
  });

  return (
    <>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Village Explorers team</p>
          <h1>Hello, {s.displayName?.split(" ")[0] ?? "there"}</h1>
        </div>
      </div>
      {data.tourDone === 0 && (
        <div className="ve-notice" role="note" style={{ marginBottom: "1rem" }} data-testid="tour-prompt">
          <p><strong>New here?</strong> A ten-step tour with fictional families shows where everything is. <Link className="ve-textlink" href="/admin/help#tour">Take the tour</Link></p>
        </div>
      )}
      {(s.staffRole === "owner" || s.staffRole === "admin") && data.samples > 0 && (
        <div className="ve-notice" role="note" style={{ marginBottom: "1rem" }}>
          <p>{data.samples} sample item{data.samples === 1 ? " is" : "s are"} waiting for your decision before launch. <Link className="ve-textlink" href="/admin/content">Open Content review</Link></p>
        </div>
      )}
      <div className="ve-stats" style={{ marginBottom: "1.5rem" }}>
        <div className="ve-stat"><b>{data.families.length}</b><span>Families you&apos;re assigned to</span></div>
        <Link className="ve-stat" href="/admin/feedback" style={{ textDecoration: "none", color: "inherit" }}><b>{data.toReview}</b><span>Notes from caregivers to review</span></Link>
        <div className="ve-stat"><b>{data.plans.filter((p) => p.status === "draft").length}</b><span>Upcoming weeks still in draft</span></div>
        <Link className="ve-stat" href="/admin/library" style={{ textDecoration: "none", color: "inherit" }}><b>{data.drafts}</b><span>Library drafts</span></Link>
        <Link className="ve-stat" href="/admin/messages" style={{ textDecoration: "none", color: "inherit" }}><b>{data.unread}</b><span>Conversations with new messages</span></Link>
        <Link className="ve-stat" href="/admin/forms" style={{ textDecoration: "none", color: "inherit" }}><b>{data.formsToReview}</b><span>Forms ready to review</span></Link>
        {(s.staffRole === "owner" || s.staffRole === "admin") && (
          <Link className="ve-stat" href="/admin/inquiries" style={{ textDecoration: "none", color: "inherit" }}><b>{data.inquiries}</b><span>New family inquiries</span></Link>
        )}
      </div>
      <div className="ve-grid">
        <section className="ve-card ve-box" aria-labelledby="fam-h">
          <header><h2 id="fam-h">Your families</h2><Link className="ve-textlink" href="/admin/families">Directory</Link></header>
          {data.families.length === 0 ? <p className="ve-empty">You aren&apos;t assigned to any families yet. {s.staffRole === "educator" ? "Ask an owner or admin to assign you." : "Open Families and choose Assign me, with a short reason."}</p> : (
            <ul className="ve-list">
              {data.families.map((f) => (
                <li key={f.id} className="ve-row">
                  <Link className="ve-textlink" href={`/admin/families/${f.id}`}>{f.name}</Link>
                  <span className="ve-meta">{f.children} {f.children === 1 ? "child" : "children"}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="ve-card ve-box" aria-labelledby="plans-h">
          <h2 id="plans-h">This week and next</h2>
          {data.plans.length === 0 ? <p className="ve-empty">No weeks planned yet. Open a child to schedule one.</p> : (
            <ul className="ve-list">
              {data.plans.map((p) => (
                <li key={p.id} className="ve-row">
                  <Link className="ve-textlink" href={`/admin/plans/${p.id}`}>{p.first_name} · week of {shortDate(p.week_start)}</Link>
                  <span className={`ve-tag${p.status === "draft" ? " ve-tag--draft" : ""}`}>{p.status} · {p.items} {p.items === 1 ? "activity" : "activities"}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
