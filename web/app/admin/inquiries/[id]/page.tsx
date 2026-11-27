import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { longDate } from "@/lib/lesson";
import { convertInquiryAction, updateInquiryAction } from "../../comms-actions";

export const metadata = { title: "Inquiry" };

const STATUS: Record<string, string> = { new: "New", contacted: "Contacted", invited: "Invited", closed: "Closed" };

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
          <select id="iq-status" name="status" className="ve-input" defaultValue={i.status}>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        <div className="ve-field"><label className="ve-label" htmlFor="iq-notes">Team notes (only owners and admins see these)</label>
          <textarea id="iq-notes" name="notes" className="ve-textarea" rows={4} maxLength={5000} defaultValue={i.notes} /></div>
        <div className="ve-actions"><button className="ve-btn ve-btn--secondary" type="submit">Save</button></div>
      </form>

      {i.family_id ? (
        <p className="ve-staff-reply">Family account created. <Link className="ve-textlink" href={`/admin/families/${i.family_id}`}>Open the family</Link></p>
      ) : i.status !== "closed" && (
        <form action={convertInquiryAction} className="ve-card ve-box ve-form">
          <h2>Create their family account</h2>
          <p className="ve-muted">Creates the family, assigns you to it, and emails {i.parent_name} an invitation to become the account holder. Add children after they accept.</p>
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
    </div>
  );
}
