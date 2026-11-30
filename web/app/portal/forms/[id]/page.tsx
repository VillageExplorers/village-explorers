import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { FormAnswers, FormInputs } from "@/components/app/FormFields";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { FORM_STATUS, formDraft, formFiles, latestResponse, listFormRequests } from "@/lib/comms";
import { shortDate } from "@/lib/lesson";
import { saveFormDraftAction, submitFormAction } from "@/app/portal/actions";

export const metadata = { title: "Form" };

export default async function FormPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireFamilySession();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), async (q) => {
    const form = (await listFormRequests(q)).find((f) => f.id === id);
    if (!form) return null;
    const canAnswer = (await q.query<{ ok: boolean }>("select can_answer_form(r) ok from form_requests r where r.id = $1", [id])).rows[0]?.ok ?? false;
    return { form, canAnswer, last: await latestResponse(q, id), draft: await formDraft(q, id), files: await formFiles(q, id) };
  });
  if (!d) notFound();
  const { form, last, draft, files, canAnswer } = d;
  const waiting = form.status === "open" || form.status === "draft" || form.status === "returned";
  const editable = waiting && canAnswer;

  return (
    <div className="ve-stack" style={{ maxWidth: "42rem" }}>
      <p className="ve-breadcrumb"><Link href="/portal/forms">Forms &amp; documents</Link></p>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">{form.child ? `For ${form.child}` : form.family}</p>
          <h1>{form.title}</h1>
          {form.description && <p className="ve-muted">{form.description}</p>}
        </div>
        <span className={`ve-tag${form.status === "returned" ? " ve-tag--clay" : form.status === "accepted" ? " ve-tag--forest" : ""}`}>{FORM_STATUS[form.status]}</span>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      {form.status === "returned" && form.review_note && (
        <div className="ve-notice" role="note"><p><strong>Revision required.</strong> The team asked: {form.review_note}</p></div>
      )}
      {form.assignee && (
        <p className="ve-meta">{form.assignee_id === s.userId ? "Assigned to you." : `Assigned to ${form.assignee}; only they can fill it in.`}</p>
      )}
      {draft && editable && (
        <p className="ve-meta" data-testid="draft-saved">Draft saved {shortDate(draft.saved_at)}{draft.by ? ` by ${draft.by}` : ""}. The team can&apos;t see it until you send it.</p>
      )}
      {editable ? (
        <form action={submitFormAction} className="ve-card ve-box ve-form">
          <input type="hidden" name="request_id" value={form.id} />
          <p className="ve-notice" role="note">Development build: answer with made-up details only.</p>
          <FormInputs fields={form.fields} answers={draft?.answers ?? last?.answers} files={files} />
          {form.requires_signature && (
            <div className="ve-field">
              <label className="ve-label" htmlFor="signed_name">Type your full name to sign</label>
              <p className="ve-hint" id="sign-hint">Signing means the answers are true to the best of your knowledge.</p>
              <input id="signed_name" name="signed_name" className="ve-input" required minLength={2} maxLength={120} autoComplete="name" aria-describedby="sign-hint" />
            </div>
          )}
          {form.due_on && <p className="ve-meta">Please return by {shortDate(form.due_on)}.</p>}
          <div className="ve-actions">
            <button className="ve-btn" type="submit">Send to the team</button>
            <button className="ve-btn ve-btn--secondary" type="submit" formAction={saveFormDraftAction} formNoValidate>Save draft</button>
          </div>
        </form>
      ) : waiting && !last ? (
        <p className="ve-empty">{form.assignee ? `Waiting for ${form.assignee}.` : "Waiting for a guardian to fill this in."}</p>
      ) : last ? (
        <section className="ve-card ve-box">
          <h2>What you sent</h2>
          <FormAnswers fields={form.fields} answers={last.answers} files={files} signedName={last.signed_name} submittedAt={last.submitted_at} by={last.by} />
          {form.review_note && <p className="ve-staff-reply">{form.review_note}</p>}
        </section>
      ) : (
        <p className="ve-empty">This form is no longer needed.</p>
      )}
    </div>
  );
}
