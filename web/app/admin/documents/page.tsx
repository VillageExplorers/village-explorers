import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { DOC_KIND, listDocuments } from "@/lib/comms";
import { shortDate } from "@/lib/lesson";

export const metadata = { title: "Documents" };

/* Every document for the families you're assigned to, in one searchable list. */
export default async function Documents({ searchParams }: { searchParams: Promise<{ kind?: string; find?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const kinds = Object.keys(DOC_KIND).filter((k) => k !== "photo");
  const kind = kinds.includes(sp.kind ?? "") ? sp.kind! : "";
  const find = (sp.find ?? "").trim().slice(0, 80);
  const all = await asUser(asSessionUser(s), (q) => listDocuments(q));
  const needle = find.toLowerCase();
  const docs = all.filter((d) => (!kind || d.kind === kind)
    && (!needle || [d.filename, d.family, d.child, d.form].some((x) => x?.toLowerCase().includes(needle))));

  return (
    <>
      <div className="ve-page-head">
        <div>
          <h1>Documents</h1>
          <p className="ve-muted">Learning packets, consent forms and family documents for the families you&apos;re assigned to. To add one, open the family&apos;s page. Opening a document is recorded.</p>
        </div>
      </div>
      <form className="ve-filterbar" role="search">
        <div className="ve-field">
          <label className="ve-label" htmlFor="d-find">Find a document</label>
          <input id="d-find" name="find" type="search" className="ve-input" defaultValue={find} placeholder="File, family or child" />
        </div>
        <div className="ve-field">
          <label className="ve-label" htmlFor="d-kind">Type</label>
          <select id="d-kind" name="kind" className="ve-select" defaultValue={kind}>
            <option value="">All types</option>
            {kinds.map((k) => <option key={k} value={k}>{DOC_KIND[k]}</option>)}
          </select>
        </div>
        <Submit className="ve-btn ve-btn--secondary">Show</Submit>
        {(kind || find) && <Link className="ve-textlink" href="/admin/documents">Clear</Link>}
      </form>
      {docs.length === 0 ? <p className="ve-empty">{all.length ? "No documents match. Try a different word or type." : "No documents yet. Upload one from a family's page."}</p> : (
        <section className="ve-card ve-box" aria-label="Documents">
          <table className="ve-table" data-testid="documents">
            <thead><tr><th scope="col">Document</th><th scope="col">Type</th><th scope="col">Family</th><th scope="col">Who can open it</th><th scope="col">Added</th></tr></thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <th scope="row"><a className="ve-textlink" href={`/api/files/${d.id}`}>{d.filename}</a>{d.form && <span className="ve-meta">From the form &ldquo;{d.form}&rdquo;</span>}</th>
                  <td data-label="Type">{DOC_KIND[d.kind] ?? d.kind}</td>
                  <td data-label="Family">{d.family}{d.child ? ` · ${d.child}` : ""}</td>
                  <td data-label="Who can open it">{d.shared_with ? `Guardians, the team and ${d.shared_with}` : d.share_with_caregivers ? "Guardians, the team and allowed caregivers" : "Guardians and the team"}</td>
                  <td data-label="Added">{shortDate(d.created_at)}{d.uploaded_by ? ` · ${d.uploaded_by}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
