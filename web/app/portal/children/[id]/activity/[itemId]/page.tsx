import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { LessonView } from "@/components/app/LessonView";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { childPerms } from "@/lib/family";
import { mergeLesson, PARTICIPATION, shortDate, weekday, type LessonBody } from "@/lib/lesson";
import { completeActivityAction, saveMaterialsAction } from "@/app/portal/actions";
import { FavoriteButton } from "@/components/app/Resources";
import { COLLECTIONS, relatedResources, resourceHref, type Resource, type ResourceBody } from "@/lib/resources";

export const metadata = { title: "Activity" };

export default async function ActivityPage({ params, searchParams }: {
  params: Promise<{ id: string; itemId: string }>; searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { id, itemId } = await params;
  const sp = await searchParams;
  const s = await requireFamilySession();
  if (!/^[0-9a-f-]{36}$/i.test(itemId)) notFound();
  const d = await asUser(asSessionUser(s), async (q) => {
    // Visible only if this plan is published and this adult may see this child's plan.
    const item = (await q.query<{ master_id: string; related: string[]; favorite: boolean; scheduled_on: string | null; personal_note: string | null; title: string; kind: string; theme: string | null; minutes: number | null; age_min: number; age_max: number; body: LessonBody & ResourceBody; label: string | null; changes: LessonBody | null; adaptation_child: string | null }>(
      `select m.id master_id, m.related, exists (select 1 from resource_favorites f where f.master_id = m.id and f.user_id = auth.uid()) favorite,
              i.scheduled_on::text, i.personal_note, m.title, m.kind::text, m.theme, m.minutes, m.age_min, m.age_max, m.body,
              a.label, a.changes, a.child_id adaptation_child
       from plan_items i join weekly_plans p on p.id = i.plan_id join master_resources m on m.id = i.master_id
       left join resource_adaptations a on a.id = i.adaptation_id
       where i.id = $1 and p.child_id = $2`, [itemId, id])).rows[0];
    if (!item) return null;
    const perms = await childPerms(q, id);
    const guidance = perms.support
      ? (await q.query<{ g: string | null }>("select caregiver_guidance g from child_support_needs where child_id = $1", [id])).rows[0]?.g ?? null
      : (await q.query<{ g: string | null }>("select caregiver_guidance($1) g", [id])).rows[0]?.g ?? null;
    const progress = (await q.query<{ materials_checked: string[] }>("select materials_checked from plan_item_progress where plan_item_id = $1", [itemId])).rows[0];
    const done = (await q.query<{ participation: string; by: string; completed_at: string; body: string | null; staff_note: string | null }>(
      `select ac.participation, p.display_name by, ac.completed_at::text, o.body, o.staff_note
       from activity_completions ac join profiles p on p.id = ac.completed_by left join observations o on o.id = ac.observation_id
       where ac.plan_item_id = $1 order by ac.completed_at desc`, [itemId])).rows;
    const first = (await q.query<{ first_name: string }>("select first_name from children where id = $1", [id])).rows[0].first_name;
    const related: Resource[] = await relatedResources(q, item.related ?? []);
    return { item, perms, guidance, progress, done, first, related };
  });
  if (!d) notFound();
  const lesson = mergeLesson(d.item, d.item.label ? { label: d.item.label, changes: d.item.changes ?? {}, child_id: d.item.adaptation_child } : null, d.item.personal_note);
  const checked = new Set(d.progress?.materials_checked ?? []);
  const canLog = d.perms.log || d.perms.guardian;
  const another = d.item.body.another_way;
  const back = `/portal/children/${id}/activity/${itemId}`;

  return (
    <div className="ve-stack" style={{ maxWidth: "48rem" }}>
      <p className="ve-breadcrumb"><Link href={`/portal/children/${id}`}>{d.first}&apos;s week</Link>{d.item.scheduled_on ? ` · ${weekday(d.item.scheduled_on)} ${shortDate(d.item.scheduled_on)}` : ""}</p>
      <Flash ok={sp.ok} error={sp.error} />
      <LessonView lesson={lesson} guidance={d.guidance}>
        {lesson.materials && lesson.materials.length > 0 && (
          <section className="ve-card ve-box" aria-labelledby="mat-h">
            <h2 id="mat-h">What you&apos;ll need</h2>
            <form action={saveMaterialsAction} className="ve-stack-sm">
              <input type="hidden" name="child_id" value={id} />
              <input type="hidden" name="item_id" value={itemId} />
              <ul className="ve-checklist">
                {lesson.materials.map((m) => (
                  <li key={m}><label><input type="checkbox" name="material" value={m} defaultChecked={checked.has(m)} /><span>{m}</span></label></li>
                ))}
              </ul>
              <div className="ve-actions"><button className="ve-btn ve-btn--small ve-btn--secondary" type="submit">Save checklist</button></div>
            </form>
          </section>
        )}
      </LessonView>

      <div className="ve-row"><FavoriteButton r={{ id: d.item.master_id, favorite: d.item.favorite, title: d.item.title }} back={back} /></div>

      {another && (another.shorter || another.swaps || another.siblings) && (
        <section className="ve-card ve-box" aria-labelledby="another-h" data-testid="try-another-way">
          <h2 id="another-h">Try it another way</h2>
          <dl className="ve-dl">
            {another.shorter && <><dt>A shorter version</dt><dd>{another.shorter}</dd></>}
            {another.swaps && <><dt>Materials swaps</dt><dd>{another.swaps}</dd></>}
            {another.siblings && <><dt>When siblings join</dt><dd>{another.siblings}</dd></>}
          </dl>
          {d.related.some((r) => r.collection === "adapted") && <p className="ve-meta">More adapted ideas are linked below.</p>}
        </section>
      )}

      {d.related.length > 0 && (
        <section className="ve-card ve-box" aria-labelledby="rel-h" data-testid="related-resources">
          <h2 id="rel-h">Goes with this activity</h2>
          <ul className="ve-list">
            {d.related.map((r) => (
              <li key={r.id}>
                <p><Link className="ve-textlink" href={resourceHref(r)}>{r.collection === "training" ? `Watch: ${r.title}` : r.title}</Link>{r.sample ? " (sample)" : ""}</p>
                <p className="ve-meta">{r.collection ? COLLECTIONS[r.collection].title : r.kind}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {d.done.length > 0 && (
        <section className="ve-card ve-box" aria-labelledby="done-h">
          <h2 id="done-h">Done</h2>
          <ul className="ve-list">
            {d.done.map((c, i) => (
              <li key={i}>
                <p className="ve-meta">{c.by} · {shortDate(c.completed_at)} · {PARTICIPATION[c.participation]}</p>
                {c.body && <p>{c.body}</p>}
                {c.staff_note && <p className="ve-staff-reply"><strong>Village Explorers: </strong>{c.staff_note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {canLog ? (
        <section className="ve-card ve-box" aria-labelledby="fin-h">
          <h2 id="fin-h">How did it go?</h2>
          <p className="ve-muted">There are no right answers. What you notice helps Bianca and Alex shape {d.first}&apos;s next activities.</p>
          <form action={completeActivityAction} className="ve-stack-sm">
            <input type="hidden" name="child_id" value={id} />
            <input type="hidden" name="item_id" value={itemId} />
            <fieldset className="ve-chips">
              <legend className="ve-label">{d.first}&apos;s way of joining in</legend>
              {Object.entries(PARTICIPATION).map(([k, v]) => (
                <label key={k} className="ve-chip"><input type="radio" name="participation" value={k} required /><span>{v}</span></label>
              ))}
            </fieldset>
            <div className="ve-field">
              <label className="ve-label" htmlFor="obs">What did you notice?</label>
              <textarea id="obs" name="body" className="ve-textarea" placeholder="What caught their attention, what they said, what they tried" />
            </div>
            <div className="ve-field">
              <label className="ve-label" htmlFor="disc">A discovery (optional)</label>
              <input id="disc" name="discoveries" className="ve-input" placeholder="e.g. counted 14 lines on the oak leaf" />
            </div>
            <div className="ve-field">
              <label className="ve-label" htmlFor="ints">Interests you spotted (optional)</label>
              <input id="ints" name="interests" className="ve-input" placeholder="maps, counting, bugs" />
              <p className="ve-hint">Separate with commas.</p>
            </div>
            <div className="ve-actions"><button className="ve-btn" type="submit">Mark as done</button></div>
          </form>
        </section>
      ) : (
        <p className="ve-meta">You can see this activity. Marking it done is up to the family and caregivers they&apos;ve asked to share notes.</p>
      )}
    </div>
  );
}
