import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/app/PrintButton";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { listResources, resourcesAllowed } from "@/lib/resources";

export const metadata = { title: "Print Around the Table cards" };

/** Printable card sheet: every published card, six to a page. */
export default async function PrintCards() {
  const s = await requireFamilySession();
  const cards = await asUser(asSessionUser(s), async (q) => ((await resourcesAllowed(q)) ? listResources(q, "around_the_table") : null));
  if (!cards) notFound();
  return (
    <div className="ve-stack">
      <div className="ve-page-head ve-no-print">
        <div><p className="ve-breadcrumb"><Link href="/portal/table">Around the Table</Link></p><h1>Print cards</h1></div>
        <PrintButton />
      </div>
      <div className="ve-print-cards">
        {cards.map((c) => (
          <article key={c.id} className="ve-print-card">
            <p className="ve-eyebrow">{c.body.card === "game" ? "Quick game" : "Conversation"}{c.sample ? " · Sample" : ""}</p>
            <h2>{c.body.prompt}</h2>
            {c.body.steps && c.body.steps.length > 0 && <ol>{c.body.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>}
            {c.body.toddler && <p><strong>Little ones: </strong>{c.body.toddler}</p>}
          </article>
        ))}
      </div>
    </div>
  );
}
