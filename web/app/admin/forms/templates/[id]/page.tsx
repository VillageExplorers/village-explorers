import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { FormBuilder } from "@/components/app/FormBuilder";
import { FormInputs } from "@/components/app/FormFields";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import type { FormField } from "@/lib/comms";
import { saveFormTemplateAction, setFormTemplateStatusAction } from "../../../comms-actions";

export const metadata = { title: "Form" };

export default async function FormTemplatePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const admin = s.staffRole === "owner" || s.staffRole === "admin";
  const t = await asUser(asSessionUser(s), async (q) => (await q.query<{
    id: string; title: string; description: string; scope: string; requires_signature: boolean; fields: FormField[]; status: string; version: number; source_filename: string | null;
  }>("select id, title, description, scope, requires_signature, fields, status::text, version, source_filename from form_templates where id = $1", [id])).rows[0]);
  if (!t) notFound();

  return (
    <>
      <p className="ve-breadcrumb"><Link href="/admin/forms">Forms</Link></p>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Form library · version {t.version}</p>
          <h1>{t.title}</h1>
          <p className="ve-muted">{t.scope === "child" ? "Filled in for one child" : "Filled in for the whole family"}{t.requires_signature ? " · signed by a guardian" : ""}{t.source_filename ? ` · made from ${t.source_filename}` : ""}</p>
        </div>
        <span className={`ve-tag${t.status === "draft" ? " ve-tag--draft" : ""}`}>{t.status}</span>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-grid">
        <section className="ve-stack-sm" aria-labelledby="edit-h">
          <h2 id="edit-h">{admin ? "Edit" : "Questions"}</h2>
          {admin && (
            <form action={setFormTemplateStatusAction} className="ve-actions">
              <input type="hidden" name="id" value={t.id} />
              {t.status === "published"
                ? <Submit className="ve-btn ve-btn--secondary ve-btn--small" name="status" value="draft">Move back to drafts</Submit>
                : <Submit className="ve-btn ve-btn--small" name="status" value="published">Publish</Submit>}
            </form>
          )}
          <FormBuilder key={t.version} action={saveFormTemplateAction} template={t} disabled={!admin} />
          {admin && t.status === "published" && <p className="ve-hint">Saving creates version {t.version + 1}. Forms already sent keep the questions they were sent with.</p>}
        </section>
        <section className="ve-card ve-box ve-stack-sm" aria-labelledby="prev-h">
          <h2 id="prev-h">What families see</h2>
          <p className="ve-muted">{t.description}</p>
          <div className="ve-form"><FormInputs fields={t.fields} disabled /></div>
          {t.requires_signature && <div className="ve-field"><span className="ve-label">Type your full name to sign</span><input className="ve-input" disabled aria-label="Signature (preview)" /></div>}
        </section>
      </div>
    </>
  );
}
