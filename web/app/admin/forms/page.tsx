import Link from "next/link";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { listFormRequests, STAFF_FORM_STATUS } from "@/lib/comms";
import { shortDate } from "@/lib/lesson";

export const metadata = { title: "Forms & documents" };

export default async function AdminForms({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const admin = s.staffRole === "owner" || s.staffRole === "admin";
  const d = await asUser(asSessionUser(s), async (q) => ({
    requests: await listFormRequests(q),
    templates: (await q.query<{ id: string; title: string; scope: string; status: string; version: number; sent: number }>(
      `select t.id, t.title, t.scope, t.status::text, t.version,
              (select count(*)::int from form_requests r where r.template_id = t.id) sent
       from form_templates t order by t.status <> 'published', t.title`)).rows,
  }));
  const review = d.requests.filter((r) => r.status === "submitted");
  const waiting = d.requests.filter((r) => r.status === "open" || r.status === "returned");

  return (
    <>
      <div className="ve-page-head">
        <div>
          <h1>Forms</h1>
          <p className="ve-muted">Build a form once, send it to any family you&apos;re assigned to. Have it in Word or as a PDF already? Start from the document.</p>
        </div>
        {admin && <div className="ve-actions"><Link className="ve-btn" href="/admin/forms/from-document">Start from a document</Link>
          <Link className="ve-btn ve-btn--secondary" href="/admin/forms/templates/new">Blank form</Link></div>}
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-stack">
        <section className="ve-card ve-box ve-stack-sm" aria-labelledby="rev-h">
          <h2 id="rev-h">Ready to review</h2>
          {review.length === 0 ? <p className="ve-empty">Nothing waiting for review.</p> : (
            <ul className="ve-list" data-testid="forms-review">
              {review.map((r) => (
                <li key={r.id} className="ve-row">
                  <Link className="ve-textlink" href={`/admin/forms/requests/${r.id}`}>{r.title}</Link>
                  <span className="ve-meta">{r.family}{r.child ? ` · ${r.child}` : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="ve-card ve-box ve-stack-sm" aria-labelledby="wait-h">
          <h2 id="wait-h">Waiting for families</h2>
          {waiting.length === 0 ? <p className="ve-empty">No forms outstanding.</p> : (
            <ul className="ve-list">
              {waiting.map((r) => (
                <li key={r.id} className="ve-row">
                  <Link className="ve-textlink" href={`/admin/forms/requests/${r.id}`}>{r.title}</Link>
                  <span className="ve-meta">{r.family}{r.child ? ` · ${r.child}` : ""}{r.due_on ? ` · due ${shortDate(r.due_on)}` : ""} · {STAFF_FORM_STATUS[r.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="ve-card ve-box ve-stack-sm" aria-labelledby="lib-h">
          <h2 id="lib-h">Form library</h2>
          <ul className="ve-list" data-testid="form-templates">
            {d.templates.map((t) => (
              <li key={t.id} className="ve-row">
                <Link className="ve-textlink" href={`/admin/forms/templates/${t.id}`}>{t.title}</Link>
                <span className="ve-meta">
                  <span className={`ve-tag${t.status === "draft" ? " ve-tag--draft" : ""}`}>{t.status}</span> {t.scope === "child" ? "one child" : "whole family"} · version {t.version} · sent {t.sent}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
