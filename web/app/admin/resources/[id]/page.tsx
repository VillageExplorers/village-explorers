import Link from "next/link";
import { FileField } from "@/components/app/FileField";
import { MakeFillable } from "@/components/app/MakeFillable";
import { Submit } from "@/components/app/Submit";
import { canBeFillable } from "@/lib/uploadRules";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { ResourceForm } from "@/components/app/ResourceForm";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { COLLECTIONS, getResource, SAMPLE_NOTE } from "@/lib/resources";
import { approveResourceAction, removeResourceFileAction, setResourceStatusAction, uploadResourceFileAction } from "../../resource-actions";

export const metadata = { title: "Family resource" };

export default async function ResourceEditor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  const r = await asUser(asSessionUser(s), (q) => getResource(q, id));
  if (!r || !r.collection) notFound();
  const col = COLLECTIONS[r.collection];
  const admin = s.staffRole === "owner" || s.staffRole === "admin";
  const status = (to: string, label: string, primary = false) => (
    <form action={setResourceStatusAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value={to} />
      <Submit className={`ve-btn${primary ? "" : " ve-btn--secondary"}`}>{label}</Submit></form>
  );

  return (
    <>
      <p className="ve-breadcrumb"><Link href={`/admin/resources?collection=${r.collection}`}>{col.title}</Link></p>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">{col.title} · <span className={`ve-tag${r.status === "draft" ? " ve-tag--draft" : ""}`}>{r.status}</span>
            {r.sample && <span className="ve-tag ve-tag--draft" style={{ marginLeft: 6 }}>Sample</span>}</p>
          <h1>{r.title}</h1>
        </div>
        <div className="ve-actions">
          <Link className="ve-btn ve-btn--secondary" href={`/admin/resources/${r.id}/preview`}>Preview as a family</Link>
          {r.status === "published" ? status("draft", "Unpublish") : status("published", "Publish", true)}
          {r.status !== "archived" && status("archived", "Archive")}
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      {r.sample && (
        <div className="ve-notice" role="note">
          <p><strong>{SAMPLE_NOTE}</strong> Families see it labelled &ldquo;Sample&rdquo;. Edit it into your own words, then mark it as yours.</p>
          {admin ? (
            <form action={approveResourceAction}><input type="hidden" name="id" value={r.id} />
              <Submit className="ve-btn ve-btn--small">I&apos;ve reviewed this: remove the Sample label</Submit></form>
          ) : <p className="ve-meta">Only an owner or admin can remove the Sample label.</p>}
        </div>
      )}
      <div className="ve-grid">
        <section className="ve-card ve-box" aria-label="Edit"><ResourceForm collection={r.collection} r={r} /></section>
        {(r.collection === "coloring" || r.kind === "recipe") && (
          <section className="ve-card ve-box" aria-labelledby="files-h">
            <h2 id="files-h">{r.collection === "coloring" ? "The sheet" : "Printable copy"}</h2>
            {r.files.length === 0 ? <p className="ve-meta">No file yet.</p> : (
              <ul className="ve-list">
                {r.files.map((f) => (
                  <li key={f.id} className="ve-row">
                    {f.content_type.startsWith("image/") && <img src={`/api/library-files/${f.id}`} alt="" style={{ width: 72, border: "1px solid var(--ve-line)" }} />}
                    <a className="ve-textlink" href={`/api/library-files/${f.id}`}>{f.filename}</a>
                    {admin && canBeFillable(f.filename) && <MakeFillable id={f.id} source="library" back={`/admin/resources/${r.id}`} />}
                    <form action={removeResourceFileAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="file_id" value={f.id} />
                      <Submit className="ve-linkbtn ve-linkbtn--danger">Remove</Submit></form>
                  </li>
                ))}
              </ul>
            )}
            <form action={uploadResourceFileAction} className="ve-stack-sm" encType="multipart/form-data">
              <input type="hidden" name="id" value={r.id} />
              <FileField name="file" label="Add files" multiple required />
              <div className="ve-actions"><Submit className="ve-btn ve-btn--small ve-btn--secondary">Upload</Submit></div>
            </form>
          </section>
        )}
      </div>
    </>
  );
}
