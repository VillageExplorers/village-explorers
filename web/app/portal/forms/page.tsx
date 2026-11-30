import Link from "next/link";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { DOC_KIND, FORM_STATUS, listDocuments, listFormRequests } from "@/lib/comms";
import { shortDate } from "@/lib/lesson";
import { uploadFamilyDocumentAction } from "@/app/portal/actions";

export const metadata = { title: "Forms & documents" };

/* Guardians answer their family's forms; a caregiver sees only the forms the
   team assigned to them, and the documents shared with them. Files open
   through /api/files, never a public link. */
export default async function Forms({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => ({
    forms: await listFormRequests(q),
    docs: await listDocuments(q),
    families: (await q.query<{ id: string; name: string }>("select id, name from families where is_guardian(id) order by name")).rows,
  }));
  const waiting = (st: string) => st === "open" || st === "draft" || st === "returned";
  const todo = d.forms.filter((f) => waiting(f.status));
  const done = d.forms.filter((f) => !waiting(f.status));

  return (
    <div className="ve-stack">
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Forms &amp; documents</p>
          <h1>Paperwork, kept simple</h1>
          <p className="ve-muted">Forms the team has asked for, and the files your family shares with Village Explorers.</p>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />

      <section className="ve-stack-sm" aria-labelledby="todo-h">
        <h2 id="todo-h">To do</h2>
        {todo.length === 0 ? <p className="ve-empty">Nothing to fill in right now.</p> : (
          <ul className="ve-list" data-testid="forms-todo">
            {todo.map((f) => (
              <li key={f.id} className="ve-row">
                <div>
                  <Link className="ve-textlink" href={`/portal/forms/${f.id}`}><strong>{f.title}</strong></Link>
                  <p className="ve-meta">{f.child ? `For ${f.child}` : "Whole family"}{f.assignee ? (f.assignee_id === s.userId ? " · assigned to you" : ` · assigned to ${f.assignee}`) : ""}{f.due_on ? ` · please return by ${shortDate(f.due_on)}` : ""}</p>
                </div>
                <span className={`ve-tag${f.status === "returned" ? " ve-tag--clay" : ""}`}>{FORM_STATUS[f.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {done.length > 0 && (
        <section className="ve-stack-sm" aria-labelledby="done-h">
          <h2 id="done-h">Sent</h2>
          <ul className="ve-list">
            {done.map((f) => (
              <li key={f.id} className="ve-row">
                <div>
                  <Link className="ve-textlink" href={`/portal/forms/${f.id}`}>{f.title}</Link>
                  <p className="ve-meta">{f.child ? `For ${f.child}` : "Whole family"}</p>
                </div>
                <span className={`ve-tag${f.status === "accepted" ? " ve-tag--forest" : ""}`}>{FORM_STATUS[f.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="ve-stack-sm" aria-labelledby="docs-h">
        <h2 id="docs-h">Documents</h2>
        {d.docs.length === 0 ? <p className="ve-empty">No documents yet.</p> : (
          <ul className="ve-list" data-testid="documents">
            {d.docs.map((doc) => (
              <li key={doc.id} className="ve-row">
                <div>
                  <a className="ve-textlink" href={`/api/files/${doc.id}`}>{doc.filename}</a>
                  <p className="ve-meta">{doc.form ? `Answer to "${doc.form}"` : DOC_KIND[doc.kind]}{doc.child ? ` · ${doc.child}` : ""}{doc.shared_with ? ` · shared with ${doc.shared_with}` : ""} · {doc.uploaded_by ?? "Village Explorers"} · {shortDate(doc.created_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {d.families.map((f) => (
        <form key={f.id} action={uploadFamilyDocumentAction} className="ve-card ve-box ve-form" style={{ maxWidth: "36rem" }}>
          <h2>Share a document with the team</h2>
          <p className="ve-muted">Only {f.name} guardians and the Village Explorers team will see it.</p>
          <p className="ve-notice" role="note">Development build: upload fictional test files only.</p>
          <input type="hidden" name="family_id" value={f.id} />
          <div className="ve-field">
            <label className="ve-label" htmlFor={`file-${f.id}`}>File (PDF, JPEG, PNG or WebP, up to 5 MB)</label>
            <input id={`file-${f.id}`} name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="ve-input" required />
          </div>
          <div className="ve-actions"><button className="ve-btn ve-btn--secondary" type="submit">Upload</button></div>
        </form>
      ))}
    </div>
  );
}
