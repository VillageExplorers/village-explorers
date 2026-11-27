/* Shared reads for the family portal. Every query runs under row-level security. */
import type { Queryable } from "@/lib/db/withUser";
import { addDays, mondayOf, todayISO } from "@/lib/lesson";

export type ChildCard = { id: string; first_name: string; birth_month: string | null; role: string; relationship: string };

/** Children this adult can see, and how they're connected to each. */
export async function myChildren(q: Queryable, userId: string): Promise<ChildCard[]> {
  return (
    await q.query<ChildCard>(
      `select c.id, c.first_name, c.birth_month::text,
              case when g.user_id is not null then 'guardian' else 'caregiver' end as role,
              coalesce(g.relationship, cc.relationship, '') relationship
       from children c
       left join child_guardians g on g.child_id = c.id and g.user_id = $1 and g.status = 'active'
       left join child_caregivers cc on cc.child_id = c.id and cc.user_id = $1 and cc.status = 'active'
       order by c.first_name`,
      [userId],
    )
  ).rows;
}

export type Perms = { view_plan: boolean; log: boolean; view_photos: boolean; upload_photos: boolean; support: boolean; guardian: boolean };

export async function childPerms(q: Queryable, childId: string): Promise<Perms> {
  return (
    await q.query<Perms>(
      `select child_perm($1, 'view_plan') view_plan, child_perm($1, 'log_observations') log,
              can_view_child_photos($1) view_photos, child_perm($1, 'upload_photos') upload_photos,
              child_perm($1, 'view_support_needs') support,
              exists (select 1 from child_guardians where child_id = $1 and user_id = auth.uid() and status = 'active') guardian`,
      [childId],
    )
  ).rows[0];
}

export type PlanItem = {
  id: string; plan_id: string; week_start: string; scheduled_on: string | null; title: string; theme: string | null;
  minutes: number | null; label: string | null; personal: boolean; done: boolean;
};

/** The published week that contains today, or else the next published week. */
export async function currentWeek(q: Queryable, childId: string) {
  const monday = mondayOf(todayISO());
  const plan = (
    await q.query<{ id: string; week_start: string }>(
      `select id, week_start::text from weekly_plans
       where child_id = $1 and status = 'published' and week_start <= $3::date
       order by (week_start = $2::date) desc, week_start >= $2::date desc, abs(week_start - $2::date) limit 1`,
      [childId, monday, addDays(monday, 14)],
    )
  ).rows[0];
  if (!plan) return null;
  const items = (
    await q.query<PlanItem>(
      `select i.id, i.plan_id, p.week_start::text, i.scheduled_on::text, m.title, m.theme, m.minutes, a.label,
              a.child_id is not null personal,
              exists (select 1 from activity_completions ac where ac.plan_item_id = i.id) done
       from plan_items i join weekly_plans p on p.id = i.plan_id
       join master_resources m on m.id = i.master_id
       left join resource_adaptations a on a.id = i.adaptation_id
       where i.plan_id = $1 order by i.scheduled_on nulls last, i.position`,
      [plan.id],
    )
  ).rows;
  const isThisWeek = plan.week_start === monday;
  const today = todayISO();
  const todays = items.find((i) => i.scheduled_on === today) ?? items.find((i) => !i.done) ?? items[0] ?? null;
  return { plan, items, isThisWeek, todays, todayIsScheduled: todays?.scheduled_on === today };
}
