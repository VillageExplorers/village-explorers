import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { COLLECTIONS, listResources, type Collection } from "@/lib/resources";
import { moveResourceAction } from "../resource-actions";

export const metadata = { title: "Family resources" };

const STATUS_TAG: Record<string, string> = { draft: " ve-tag--draft", published: "", archived: "" };

/* Bianca and Alex's publishing desk for the family resource collections. */
export default async function ResourcesAdmin({ searchParams }: { searchParams: Promise<{ collection?: string; ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const current = (sp.collection && sp.collection in COLLECTIONS ? sp.collection : "around_the_table") as Collection;
  const d = await asUser(asSessionUser(s), async (q) => ({
    items: await listResources(q, current, { all: true }),
    counts: (await q.query<{ collection: Collection; published: number; draft: number; sample: number }>(
      `select collection, count(*) filter (where status = 'published')::int published, count(*) filter (where status = 'draft')::int draft,
              count(*) filter (where sample)::int sample from master_resources where collection is not null group by collection`)).rows,
  }));
  const count = (c: Collection) => d.counts.find((x) => x.collection === c);

  return (
    <>
      <div className="ve-page-head">
        <div>
          <h1>Family resources</h1>
          <p className="ve-muted">Create, edit, order, preview and publish. Anything marked Sample was written to test the portal; approve it to make it yours, or replace it.</p>
        </div>
        <Link className="ve-btn" href={`/admin/resources/new?collection=${current}`}>New in {COLLECTIONS[current].title}</Link>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <nav className="ve-tabs" aria-label="Collections">
        {(Object.keys(COLLECTIONS) as Collection[]).map((c) => (
          <Link key={c} href={`/admin/resources?collection=${c}`} aria-current={c === current ? "page" : undefined}>
            {COLLECTIONS[c].title} <span className="ve-meta">{count(c)?.published ?? 0}{count(c)?.draft ? ` + ${count(c)!.draft} draft` : ""}</span>
          </Link>
        ))}
      </nav>
      <p className="ve-muted ve-tabs-intro">{COLLECTIONS[current].intro}</p>
      {d.items.length === 0 ? <p className="ve-empty">Nothing here yet.</p> : (
        <div className="ve-card ve-box ve-table-wrap">
          <table className="ve-table ve-table--lines" data-testid="resource-table">
            <thead><tr><th scope="col">Order</th><th scope="col">Title</th><th scope="col">Status</th><th scope="col">Ages</th><th scope="col"><span className="ve-sr-only">Move</span></th></tr></thead>
            <tbody>
              {d.items.map((r, i) => (
                <tr key={r.id}>
                  <td className="ve-wide-only">{i + 1}</td>
                  <td><Link className="ve-textlink" href={`/admin/resources/${r.id}`}>{r.title}</Link>
                    {r.collection === "around_the_table" && <span className="ve-meta"> · {r.body.card === "game" ? "game" : "topic"}</span>}</td>
                  <td><span className={`ve-tag${STATUS_TAG[r.status] ?? ""}`}>{r.status}</span>{r.sample && <span className="ve-tag ve-tag--draft" style={{ marginLeft: 4 }}>Sample</span>}</td>
                  <td data-label="Ages">{r.age_min}–{r.age_max}</td>
                  <td className="ve-movers">
                    {r.status !== "archived" && (["up", "down"] as const).map((dir) => (
                      <form key={dir} action={moveResourceAction}>
                        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="dir" value={dir} /><input type="hidden" name="collection" value={current} />
                        <Submit className="ve-iconbtn" aria-label={`Move ${r.title} ${dir}`} disabled={(dir === "up" && i === 0) || (dir === "down" && i === d.items.length - 1)}>{dir === "up" ? "↑" : "↓"}</Submit>
                      </form>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
