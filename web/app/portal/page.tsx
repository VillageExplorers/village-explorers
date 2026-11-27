import Link from "next/link";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { currentWeek, myChildren } from "@/lib/family";
import { ageFrom, longDate, todayISO } from "@/lib/lesson";

export const metadata = { title: "Home" };

export default async function FamilyHome({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const s = await requireFamilySession();
  const kids = await asUser(asSessionUser(s), async (q) => {
    const out = [];
    for (const k of await myChildren(q, s.userId)) out.push({ ...k, week: await currentWeek(q, k.id) });
    return out;
  });
  const first = s.displayName?.split(" ")[0];

  return (
    <div className="ve-stack">
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">{longDate(todayISO())}</p>
          <h1>{welcome ? "Welcome" : "Hello"}{first ? `, ${first}` : ""}</h1>
        </div>
      </div>
      {welcome && <p className="ve-flash ve-flash--ok" role="status">You&apos;re in. You&apos;ll see the children and information you&apos;ve been given access to.</p>}
      {kids.length === 0 ? (
        <p className="ve-empty">Your access isn&apos;t set up yet. Once a family invites you for a child, they&apos;ll appear here.</p>
      ) : (
        <div className="ve-grid">
          {kids.map((k) => (
            <article key={k.id} className="ve-card ve-box" aria-labelledby={`k-${k.id}`}>
              <header style={{ justifyContent: "flex-start" }}>
                <span className="ve-avatar ve-avatar--lg" aria-hidden="true">{k.first_name[0]}</span>
                <div>
                  <h2 id={`k-${k.id}`}>{k.first_name}</h2>
                  <p className="ve-meta">{ageFrom(k.birth_month) !== null ? `Age ${ageFrom(k.birth_month)} · ` : ""}You&apos;re {k.role === "guardian" ? "a parent or guardian" : `their ${k.relationship}`}</p>
                </div>
              </header>
              {k.week?.todays ? (
                <p><span className="ve-meta">{k.week.todayIsScheduled ? "Today" : k.week.isThisWeek ? "This week" : "Coming up"}: </span><strong>{k.week.todays.title}</strong></p>
              ) : (
                <p className="ve-meta">No plan to show yet.</p>
              )}
              <p><Link className="ve-btn ve-btn--small" href={`/portal/children/${k.id}`}>Open {k.first_name}&apos;s week</Link></p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
