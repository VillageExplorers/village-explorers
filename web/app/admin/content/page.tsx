import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { COLLECTIONS, type Collection } from "@/lib/resources";
import { approveFormTemplateAction, approveResourceFromReviewAction, archiveAllSamplesAction, archiveFromReviewAction } from "../resource-actions";

export const metadata = { title: "Content review" };

type Item = { id: string; title: string; where: string; status: string; edit: string; kind: "resource" | "form" };

/*
  Everything written for testing that families could read, in one list, so
  Bianca and Alex can decide on each piece: make it their own, replace it, or
  archive it. A production database refuses sample content, so nothing on
  this list can go live by accident.
*/
export default async function ContentReview({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (!(s.staffRole === "owner" || s.staffRole === "admin")) notFound();
  const d = await asUser(asSessionUser(s), async (q) => {
    const resources = (await q.query<{ id: string; title: string; collection: Collection | null; status: string }>(
      `select id, title, collection, status::text from master_resources where sample and status <> 'archived'
       order by collection nulls first, position, title`)).rows;
    const forms = (await q.query<{ id: string; title: string; status: string }>(
      "select id, title, status from form_templates where sample and status <> 'archived' order by title")).rows;
    const own = (await q.query<{ n: number }>(
      "select ((select count(*) from master_resources where not sample and status = 'published') + (select count(*) from form_templates where not sample and status = 'published'))::int n")).rows[0].n;
    return { resources, forms, own };
  });
  const items: Item[] = [
    ...d.resources.map((r) => ({
      id: r.id, title: r.title, status: r.status, kind: "resource" as const,
      where: r.collection ? COLLECTIONS[r.collection].title : "Learning library",
      edit: r.collection ? `/admin/resources/${r.id}` : `/admin/library/${r.id}`,
    })),
    ...d.forms.map((f) => ({ id: f.id, title: f.title, status: f.status, kind: "form" as const, where: "Forms", edit: `/admin/forms/templates/${f.id}` })),
  ];

  return (
    <>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Learning content</p>
          <h1>Content review</h1>
          <p className="ve-muted">Sample content was written to test the portal, not by you. For each piece: <strong>Edit</strong> it into your own words, <strong>Mark as ours</strong> once you&apos;re happy with it, or <strong>Archive</strong> it. Sample content can never be published to the live site.</p>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-stats" style={{ marginBottom: "1.5rem" }}>
        <div className="ve-stat"><b>{items.length}</b><span>Sample items waiting for you</span></div>
        <div className="ve-stat"><b>{d.own}</b><span>Your own published items</span></div>
      </div>
      {items.length === 0 ? (
        <p className="ve-empty" data-testid="review-empty">Nothing left to review. Everything families can see is your own content.</p>
      ) : (
        <div className="ve-table-wrap">
          <table className="ve-table" data-testid="content-review">
            <thead><tr><th scope="col">Title</th><th scope="col">Where</th><th scope="col">Status</th><th scope="col">Decide</th></tr></thead>
            <tbody>
              {items.map((i) => (
                <tr key={`${i.kind}-${i.id}`}>
                  <th scope="row">{i.title}</th>
                  <td>{i.where}</td>
                  <td><span className={`ve-tag${i.status === "published" ? " ve-tag--forest" : " ve-tag--draft"}`}>{i.status === "published" ? "Families see it" : i.status}</span></td>
                  <td className="ve-row" style={{ justifyContent: "flex-start" }}>
                    <Link className="ve-textlink" href={i.edit}>Edit</Link>
                    <form action={i.kind === "form" ? approveFormTemplateAction : approveResourceFromReviewAction}>
                      <input type="hidden" name="id" value={i.id} /><button className="ve-linkbtn" type="submit">Mark as ours</button>
                    </form>
                    <form action={archiveFromReviewAction}>
                      <input type="hidden" name="id" value={i.id} /><input type="hidden" name="kind" value={i.kind} />
                      <button className="ve-linkbtn" type="submit">Archive</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {items.length > 0 && (
        <details className="ve-card ve-box" style={{ marginTop: "1.5rem" }}>
          <summary className="ve-linkbtn">Archive every remaining sample at once</summary>
          <form action={archiveAllSamplesAction} className="ve-stack-sm" style={{ marginTop: "0.75rem" }}>
            <p>Use this when you&apos;re ready to start with only your own content. Archived items disappear from families&apos; resource pages; activities already in a child&apos;s published week stay there. You can reopen any archived item from its page.</p>
            <label className="ve-check"><input type="checkbox" name="confirm" /> Archive all {items.length} sample items</label>
            <div className="ve-actions"><button className="ve-btn ve-btn--small ve-btn--secondary" type="submit">Archive all samples</button></div>
          </form>
        </details>
      )}
    </>
  );
}
