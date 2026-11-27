import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonView } from "@/components/app/LessonView";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { mergeLesson, shortDate, weekday, type LessonBody } from "@/lib/lesson";

export const metadata = { title: "Preview" };

/** What the family will see for each activity, including drafts. */
export default async function PlanPreview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), async (q) => {
    const plan = (await q.query<{ first_name: string; week_start: string }>(
      "select c.first_name, p.week_start::text from weekly_plans p join children c on c.id = p.child_id where p.id = $1", [id])).rows[0];
    if (!plan) return null;
    const items = (await q.query<{ id: string; scheduled_on: string | null; personal_note: string | null; title: string; kind: string; theme: string | null; minutes: number | null; age_min: number; age_max: number; body: LessonBody; label: string | null; changes: LessonBody | null; child_id: string | null }>(
      `select i.id, i.scheduled_on::text, i.personal_note, m.title, m.kind::text, m.theme, m.minutes, m.age_min, m.age_max, m.body,
              a.label, a.changes, a.child_id
       from plan_items i join master_resources m on m.id = i.master_id left join resource_adaptations a on a.id = i.adaptation_id
       where i.plan_id = $1 order by i.scheduled_on nulls last, i.position`, [id])).rows;
    return { plan, items };
  });
  if (!d) notFound();
  return (
    <>
      <p className="ve-breadcrumb"><Link href={`/admin/plans/${id}`}>Back to the plan</Link></p>
      <p className="ve-notice" role="note">Preview: this is how {d.plan.first_name}&apos;s family will see the week of {shortDate(d.plan.week_start)}.</p>
      <div className="ve-stack" style={{ marginTop: "1.5rem", maxWidth: "48rem" }}>
        {d.items.map((i) => (
          <article key={i.id} className="ve-card ve-box">
            {i.scheduled_on && <p className="ve-meta">{weekday(i.scheduled_on)} {shortDate(i.scheduled_on)}</p>}
            <LessonView lesson={mergeLesson(i, i.label ? { label: i.label, changes: i.changes ?? {}, child_id: i.child_id } : null, i.personal_note)} />
          </article>
        ))}
      </div>
    </>
  );
}
