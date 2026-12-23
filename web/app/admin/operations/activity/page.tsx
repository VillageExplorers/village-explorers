import Link from "next/link";
import { notFound } from "next/navigation";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { longDate } from "@/lib/lesson";
import { describe, recentAudit, type AuditRow } from "@/lib/ops";

export const metadata = { title: "Activity history" };

const WHO = { all: "People", team: "The team", families: "Families", system: "The system" } as const;
type Who = keyof typeof WHO;
const by = (a: AuditRow): Who => (a.staff_actor ? "team" : a.actor ? "families" : "system");

/* The audit history in plain sentences, day by day. It can't be edited. */
export default async function Activity({ searchParams }: { searchParams: Promise<{ who?: string; n?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (!(s.staffRole === "owner" || s.staffRole === "admin")) notFound();
  const who = (sp.who && sp.who in WHO ? sp.who : "all") as Who;
  const n = Math.min(500, Math.max(100, Number(sp.n) || 100));
  const rows = await asUser(asSessionUser(s), (q) => recentAudit(q, n, { peopleOnly: who !== "system" }));
  const shown = rows.filter((a) => who === "all" || by(a) === who);
  const days: { day: string; items: { text: string; time: string; count: number; id: string }[] }[] = [];
  for (const a of shown) {
    const iso = new Date(a.at).toISOString();
    const text = describe(a);
    let d = days.at(-1);
    if (d?.day !== iso.slice(0, 10)) days.push(d = { day: iso.slice(0, 10), items: [] });
    const last = d!.items.at(-1);
    // The same thing several times in a row reads as one line with a count.
    if (last?.text === text) last.count++;
    else d!.items.push({ text, time: iso.slice(11, 16), count: 1, id: a.id });
  }

  return (
    <>
      <div className="ve-page-head">
        <div>
          <h1>Activity history</h1>
          <p className="ve-muted">Who changed what, newest first. This record can&apos;t be edited or deleted, and only owners and admins see it.</p>
        </div>
      </div>
      <nav className="ve-tabs" aria-label="Show changes by">
        {(Object.keys(WHO) as Who[]).map((k) => (
          <Link key={k} href={k === "all" ? "/admin/operations/activity" : `/admin/operations/activity?who=${k}`} aria-current={k === who ? "page" : undefined}>{WHO[k]}</Link>
        ))}
      </nav>
      {days.length === 0 ? <p className="ve-empty">Nothing recorded here yet.</p> : (
        <div className="ve-stack" data-testid="audit">
          {days.map((d) => (
            <section key={d.day} className="ve-card ve-box" aria-labelledby={`day-${d.day}`}>
              <h2 id={`day-${d.day}`}>{longDate(d.day)}</h2>
              <ol className="ve-audit">
                {d.items.map((i) => <li key={i.id}><time>{i.time}</time><span>{i.text}{i.count > 1 && <span className="ve-meta"> · {i.count} times</span>}</span></li>)}
              </ol>
            </section>
          ))}
        </div>
      )}
      <p className="ve-meta" style={{ marginTop: "1rem" }}>Showing the latest {rows.length} changes. Times are UTC. {rows.length === n && n < 500 && <Link className="ve-textlink" href={`/admin/operations/activity?${who === "all" ? "" : `who=${who}&`}n=${n + 100}`}>Show more</Link>}</p>
    </>
  );
}
