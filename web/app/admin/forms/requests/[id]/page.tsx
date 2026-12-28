import Link from "next/link";
import { Submit } from "@/components/app/Submit";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { FormAnswers } from "@/components/app/FormFields";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { formFiles, latestResponse, listFormRequests, STAFF_FORM_STATUS } from "@/lib/comms";
import { shortDate } from "@/lib/lesson";
import { reviewFormAction } from "../../../comms-actions";

export const metadata = { title: "Form answers" };

export default async function FormRequestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), async (q) => {
    const r = (await listFormRequests(q)).find((x) => x.id === id);
    return r ? { r, last: await latestResponse(q, id), files: await formFiles(q, id) } : null;
  });
  if (!d) notFound();
  const { r, last, files } = d;

  return (
    <div className="ve-stack" style={{ maxWidth: "46rem" }}>
      <p className="ve-breadcrumb"><Link href="/admin/forms">Forms</Link> · <Link href={`/admin/families/${r.family_id}`}>{r.family}</Link></p>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">{r.family}{r.child ? ` · ${r.child}` : ""}</p>
          <h1>{r.title}</h1>
          <p className="ve-muted">Sent {shortDate(r.requested_at)}{r.due_on ? ` · due ${shortDate(r.due_on)}` : ""} · {r.assignee ? `answered by ${r.assignee} only` : "any guardian can answer"}</p>
        </div>
        <span className="ve-tag">{STAFF_FORM_STATUS[r.status]}</span>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      {last ? (
        <section className="ve-card ve-box">
          <h2>Answers</h2>
          <p className="ve-hint">Restricted: visible only to this child&apos;s guardians and the team assigned to the family.</p>
          <FormAnswers fields={r.fields} answers={last.answers} files={files} signedName={last.signed_name} submittedAt={last.submitted_at} by={last.by} />
        </section>
      ) : <p className="ve-empty">{r.status === "draft" ? "The family has started this form. You'll see the answers once they send it." : "The family hasn't answered yet."}</p>}
      {r.review_note && <p className="ve-staff-reply">Your note: {r.review_note}</p>}
      {r.status === "submitted" && (
        <form action={reviewFormAction} className="ve-card ve-box ve-form">
          <input type="hidden" name="request_id" value={r.id} />
          <div className="ve-field"><label className="ve-label" htmlFor="rv-note">Note to the family (needed if you send it back)</label>
            <textarea id="rv-note" name="note" className="ve-textarea" rows={2} maxLength={1000} /></div>
          <div className="ve-actions">
            <Submit className="ve-btn" name="decision" value="accepted">Accept</Submit>
            <Submit className="ve-btn ve-btn--secondary" name="decision" value="returned">Send back for changes</Submit>
          </div>
        </form>
      )}
      {(r.status === "open" || r.status === "draft" || r.status === "returned") && (
        <form action={reviewFormAction}>
          <input type="hidden" name="request_id" value={r.id} />
          <Submit className="ve-linkbtn ve-linkbtn--danger" name="decision" value="cancelled">Cancel this form</Submit>
        </form>
      )}
    </div>
  );
}
