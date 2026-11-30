import Link from "next/link";
import { Flash } from "@/components/app/Flash";
import { NotIncluded, SampleTag } from "@/components/app/Resources";
import { TableCards, type TableCard } from "@/components/app/TableCards";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { listResources, resourcesAllowed, type Resource } from "@/lib/resources";
import { mondayOf, todayISO } from "@/lib/lesson";

export const metadata = { title: "Around the Table" };

const toCard = (r: Resource): TableCard => ({
  id: r.id, card: r.body.card === "game" ? "game" : "topic", title: r.title, prompt: r.body.prompt ?? r.title,
  toddler: r.body.toddler ?? null, steps: r.body.steps ?? [], sample: r.sample, theme: r.theme,
});

export default async function AroundTheTable({ searchParams }: { searchParams: Promise<{ card?: string; ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => {
    const allowed = await resourcesAllowed(q);
    const cards = allowed ? await listResources(q, "around_the_table") : [];
    // This week's card: the featured card on a plan the person can see.
    const featured = (await q.query<Resource & { child: string }>(
      `select m.id, m.title, m.body, m.sample, m.theme, c.first_name child from weekly_plans p
       join master_resources m on m.id = p.featured_card join children c on c.id = p.child_id
       where p.status = 'published' and p.week_start <= $1::date order by p.week_start desc limit 1`, [mondayOf(todayISO())])).rows[0] ?? null;
    return { allowed, cards, featured };
  });

  return (
    <div className="ve-stack" style={{ maxWidth: "46rem" }}>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">For the whole family</p>
          <h1>Around the Table</h1>
          <p className="ve-muted">One tap, one card. Pick a conversation prompt or a quick game, read it aloud and put the phone down.</p>
        </div>
        {d.allowed && <Link className="ve-btn ve-btn--secondary ve-btn--small" href="/portal/table/print">Print cards</Link>}
      </div>
      <Flash ok={sp.ok} error={sp.error} />

      {d.featured && (
        <section className="ve-card ve-box" aria-labelledby="week-card-h" data-testid="featured-card">
          <header><h2 id="week-card-h">This week&apos;s card</h2><SampleTag show={d.featured.sample} /></header>
          <p className="ve-meta">{d.featured.theme ? `${d.featured.theme} · ` : ""}{d.featured.title}</p>
          <p className="ve-lede" style={{ margin: 0 }}>{d.featured.body.prompt}</p>
          {d.featured.body.toddler && <p><strong>Little ones can join: </strong>{d.featured.body.toddler}</p>}
        </section>
      )}

      {!d.allowed ? <NotIncluded /> : d.cards.length === 0 ? (
        <p className="ve-empty">No cards are published yet.</p>
      ) : (
        <TableCards cards={d.cards.map(toCard)} initial={sp.card ?? null} />
      )}

      {d.allowed && (
        <p className="ve-meta">Mealtime ideas and recipes live in the <Link className="ve-textlink" href="/portal/resources/picky-eater">Picky Eater Corner</Link>.</p>
      )}
    </div>
  );
}
