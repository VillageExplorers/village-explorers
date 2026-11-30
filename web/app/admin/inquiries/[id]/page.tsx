import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { longDate } from "@/lib/lesson";
import { INQUIRY_STATUS } from "@/lib/inquiry";
import { approveInquiryAction, completeEnrollmentAction, convertInquiryAction, updateInquiryAction } from "../../comms-actions";

export const metadata = { title: "Inquiry" };

const STATUS = INQUIRY_STATUS;
const MANUAL = ["new", "contacted", "closed"];

type Progress = {
  approved: boolean; family_created: boolean; account_holder_joined: boolean; invitation_pending: boolean;
  children: number; children_without_guardian: number; profiles_started: number; caregivers: number; caregiver_invitations: number;
};

function Step({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <li className={done ? "ok" : "warn"}>
      <span className="dot" aria-hidden="true">{done ? "✓" : "·"}</span>
      <span><span className="ve-sr-only">{done ? "Done: " : "Not yet: "}</span>{children}</span>
    </li>
  );
}

export default async function InquiryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const s = await requireStaff();
  if (s.staffRole === "educator" || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const d = await asUser(asSessionUser(s), async (q) => ({
    i: (await q.query<{
      id: string; parent_name: string; email: string; children_summary: string; interests: string; message: string; how_heard: string;
      status: string; notes: string; family_id: string | null; created_at: string;
    }>("select id, parent_name, email, children_summary, interests, message, how_heard, status, notes, family_id, created_at::text from inquiries where id = $1", [id])).rows[0],
    plans: (await q.query<{ code: string; name: string }>("select code, name from membership_plans order by price_cents")).rows,
    progress: (await q.query<{ p: Progress }>("select enrollment_progress($1) p", [id]).catch(() => ({ rows: [{ p: null }] }))).rows[0].p as Progress | null,
  }));
  if (!d.i) notFound();
  const i = d.i;

  return (
    <div className="ve-stack" style={{ maxWidth: "46rem" }}>
      <p className="ve-breadcrumb"><Link href="/admin/inquiries">Inquiries</Link></p>
      <div className="ve-page-head">
        <div><p className="ve-eyebrow">Inquiry · {longDate(i.created_at)}</p><h1>{i.parent_name}</h1></div>
        <span className="ve-tag">{STATUS[i.status]}</span>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <section className="ve-card ve-box">
        <dl className="ve-dl">
          <div><dt>Email</dt><dd><a className="ve-textlink" href={`mailto:${i.email}`}>{i.email}</a></dd></div>
          <div><dt>Children</dt><dd>{i.children_summary || "Not given"}</dd></div>
          <div><dt>Learning time</dt><dd>{i.interests || "Not given"}</dd></div>
          <div><dt>Hoping for</dt><dd>{i.message || "Not given"}</dd></div>
          {i.how_heard && <div><dt>Heard about us</dt><dd>{i.how_heard}</dd></div>}
          <div><dt>Contact consent</dt><dd>Agreed to be contacted about Village Explorers</dd></div>
        </dl>
      </section>

      <form action={updateInquiryAction} className="ve-card ve-box ve-form">
        <h2>Follow-up</h2>
        <input type="hidden" name="id" value={i.id} />
        <div className="ve-field"><label className="ve-label" htmlFor="iq-status">Status</label>
          <select key={i.status} id="iq-status" name="status" className="ve-input" defaultValue={i.status}>
            {Object.entries(STATUS).filter(([k]) => MANUAL.includes(k) || k === i.status).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        <div className="ve-field"><label className="ve-label" htmlFor="iq-notes">Team notes (only owners and admins see these)</label>
          <textarea id="iq-notes" name="notes" className="ve-textarea" rows={4} maxLength={5000} defaultValue={i.notes} /></div>
        <div className="ve-actions"><button className="ve-btn ve-btn--secondary" type="submit">Save</button></div>
      </form>

      {d.progress && i.status !== "closed" && (
        <section className="ve-card ve-box ve-stack-sm" aria-labelledby="enrol-h">
          <h2 id="enrol-h">Enrollment</h2>
          <ol className="ve-health" data-testid="enrollment-steps">
            <Step done={d.progress.approved}>Approved by an owner or admin</Step>
            <Step done={d.progress.family_created}>Family account created and invitation emailed</Step>
            <Step done={d.progress.account_holder_joined}>
              {i.parent_name} accepted the invitation{!d.progress.account_holder_joined && d.progress.invitation_pending ? " (invitation waiting)" : ""}
            </Step>
            <Step done={d.progress.children > 0 && d.progress.children_without_guardian === 0}>
              Children added, each linked to a parent ({d.progress.children}{d.progress.children_without_guardian ? `, ${d.progress.children_without_guardian} without a parent yet` : ""})
            </Step>
            <Step done={d.progress.children > 0 && d.progress.profiles_started >= d.progress.children}>
              First learning profile for each child ({d.progress.profiles_started} of {d.progress.children})
            </Step>
            <Step done={d.progress.caregivers > 0}>
              Caregivers invited (optional): {d.progress.caregivers} active, {d.progress.caregiver_invitations} waiting
            </Step>
          </ol>

          {(i.status === "new" || i.status === "contacted") && (
            <form action={approveInquiryAction} className="ve-actions" data-step="approve">
              <input type="hidden" name="id" value={i.id} />
              <p className="ve-muted" style={{ margin: 0 }}>Approving records that you&apos;ve agreed to enroll this family. Nothing is sent yet.</p>
              <button className="ve-btn" type="submit">Approve enrollment</button>
            </form>
          )}

          {i.status === "approved" && !i.family_id && (
            <form action={convertInquiryAction} className="ve-form" data-step="convert">
              <h3>Create their family account</h3>
              <p className="ve-muted">Creates the family, assigns you to it, and emails {i.parent_name} an invitation to become the account holder.</p>
              <input type="hidden" name="id" value={i.id} />
              <div className="ve-form-grid">
                <div className="ve-field"><label className="ve-label" htmlFor="cv-name">Family name</label>
                  <input id="cv-name" name="family_name" className="ve-input" required maxLength={80} placeholder="e.g. Meadowbank family" /></div>
                <div className="ve-field"><label className="ve-label" htmlFor="cv-plan">Membership (proposed tiers)</label>
                  <select id="cv-plan" name="plan" className="ve-input">{d.plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</select></div>
              </div>
              <div className="ve-actions"><button className="ve-btn" type="submit">Create family and invite</button></div>
            </form>
          )}

          {i.family_id && (
            <p className="ve-staff-reply">
              Add children (with a first learning profile) and invite caregivers from the family page.{" "}
              <Link className="ve-textlink" href={`/admin/families/${i.family_id}`}>Open the family</Link>
            </p>
          )}

          {i.status === "invited" && (
            <form action={completeEnrollmentAction} className="ve-actions" data-step="enroll">
              <input type="hidden" name="id" value={i.id} />
              <button className="ve-btn" type="submit" disabled={!d.progress.account_holder_joined || d.progress.children === 0 || d.progress.children_without_guardian > 0}>Mark as enrolled</button>
              {(!d.progress.account_holder_joined || d.progress.children === 0 || d.progress.children_without_guardian > 0) && (
                <p className="ve-hint" style={{ margin: 0 }}>Available once {i.parent_name} has joined and every child is added with a parent linked.</p>
              )}
            </form>
          )}
          {i.status === "enrolled" && <p className="ve-notice" role="status">Enrolled. This family is set up.</p>}
        </section>
      )}
    </div>
  );
}
