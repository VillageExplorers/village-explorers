import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { NotIncluded, ResourceList } from "@/components/app/Resources";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { myChildren } from "@/lib/family";
import { bySlug, COLLECTIONS, listResources, resourcesAllowed, SETTINGS, SUPPORT, TRAINING_CATEGORIES, type Resource } from "@/lib/resources";
import { requestActivityHelpAction } from "@/app/portal/resource-actions";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const c = bySlug((await params).slug);
  return { title: c ? COLLECTIONS[c].title : "Resources" };
}

function groupBy(items: Resource[], key: (r: Resource) => string, labels: Record<string, string>) {
  const groups = new Map<string, Resource[]>();
  for (const r of items) {
    const k = key(r);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups.entries()].map(([k, list]) => ({ label: labels[k] ?? "More ideas", list }));
}

export default async function CollectionPage({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const c = bySlug(slug);
  if (!c || c === "around_the_table") notFound();
  const meta = COLLECTIONS[c];
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => {
    const allowed = await resourcesAllowed(q);
    const items = allowed ? await listResources(q, c) : [];
    const kids = c === "adapted" ? (await myChildren(q, s.userId)) : [];
    // For the help request: the activities in each child's published plans.
    const activities = c === "adapted" ? (await q.query<{ title: string }>(
      `select distinct m.title from plan_items i join weekly_plans p on p.id = i.plan_id join master_resources m on m.id = i.master_id
       where p.status = 'published' order by 1`)).rows.map((r) => r.title) : [];
    return { allowed, items, kids, activities };
  });

  const groups =
    c === "training" ? groupBy(d.items, (r) => r.body.category ?? "", TRAINING_CATEGORIES)
    : c === "on_the_go" ? groupBy(d.items, (r) => r.body.setting ?? "", SETTINGS)
    : c === "adapted" ? groupBy(d.items, (r) => r.body.support ?? "", SUPPORT)
    : c === "picky_eater" ? groupBy(d.items, (r) => r.kind, { caregiver_guide: "Mealtime tips", recipe: "Recipes" })
    : [{ label: "", list: d.items }];

  return (
    <div className="ve-stack" style={{ maxWidth: "52rem" }}>
      <p className="ve-breadcrumb"><Link href="/portal/more">More</Link></p>
      <div className="ve-page-head"><div><h1>{meta.title}</h1><p className="ve-muted">{meta.intro}</p></div></div>
      <Flash ok={sp.ok} error={sp.error} />

      {!d.allowed ? <NotIncluded /> : c === "coloring" ? (
        d.items.length === 0 ? <p className="ve-empty">No coloring sheets yet.</p> : (
          <ul className="ve-sheet-grid">
            {d.items.map((r) => (
              <li key={r.id}>
                <Link href={`/portal/resources/item/${r.id}`}>
                  {r.files[0] && r.files[0].content_type.startsWith("image/")
                    ? <img src={`/api/library-files/${r.files[0].id}`} alt="" loading="lazy" />
                    : <span className="ve-sheet-pdf" aria-hidden="true">PDF</span>}
                  <span className="title">{r.title}</span>
                  {r.sample && <span className="ve-tag ve-tag--draft">Sample</span>}
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : (
        groups.map((g) => (
          <section key={g.label} className="ve-stack-sm" aria-label={g.label || meta.title}>
            {g.label && <h2 className="ve-h3" style={{ margin: 0 }}>{g.label}</h2>}
            <ResourceList items={g.list} empty="Nothing published here yet." />
          </section>
        ))
      )}

      {c === "adapted" && d.kids.length > 0 && (
        <section className="ve-card ve-box" aria-labelledby="help-h" id="request-help">
          <h2 id="help-h">Request activity help</h2>
          <p className="ve-muted">Share the activity, what feels difficult and what already helps. Bianca and Alex reply privately, and may add an adapted version to your child&apos;s plan.</p>
          <form action={requestActivityHelpAction} className="ve-stack-sm">
            <div className="ve-field"><label className="ve-label" htmlFor="ah-child">For</label>
              <select id="ah-child" name="child_id" className="ve-select" required>
                {d.kids.map((k) => <option key={k.id} value={k.id}>{k.first_name}</option>)}
              </select></div>
            <div className="ve-field"><label className="ve-label" htmlFor="ah-act">Which activity?</label>
              <input id="ah-act" name="activity" className="ve-input" list="ah-acts" required maxLength={200} />
              <datalist id="ah-acts">{d.activities.map((a) => <option key={a} value={a} />)}</datalist></div>
            <div className="ve-field"><label className="ve-label" htmlFor="ah-diff">What feels difficult?</label>
              <textarea id="ah-diff" name="difficult" className="ve-textarea" required maxLength={2000} /></div>
            <div className="ve-field"><label className="ve-label" htmlFor="ah-helps">What already helps? (optional)</label>
              <textarea id="ah-helps" name="helps" className="ve-textarea" maxLength={2000} /></div>
            <p className="ve-hint">The guardians of this child and the Village Explorers team can read the request. Caregivers can&apos;t, unless they wrote it.</p>
            <div className="ve-actions"><button className="ve-btn" type="submit">Send privately</button></div>
          </form>
        </section>
      )}
    </div>
  );
}
