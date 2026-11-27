import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { shortDate } from "@/lib/lesson";

export const metadata = { title: "Inquiries" };

const INQUIRY_STATUS: Record<string, string> = { new: "New", contacted: "Contacted", invited: "Invited", closed: "Closed" };

/* Inquiries from the website. Owners and admins only (the database enforces it). */
export default async function Inquiries({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; status?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  if (s.staffRole === "educator") notFound();
  const status = sp.status && sp.status in INQUIRY_STATUS ? sp.status : null;
  const rows = await asUser(asSessionUser(s), async (q) => (await q.query<{
    id: string; parent_name: string; children_summary: string; interests: string; status: string; created_at: string;
  }>(`select id, parent_name, children_summary, interests, status, created_at::text from inquiries
      where ($1::text is null and status <> 'closed') or status = $1 order by status = 'new' desc, created_at desc limit 100`, [status])).rows);

  return (
    <>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Family inquiries</p>
          <h1>Inquiries</h1>
          <p className="ve-muted">From the website&apos;s inquiry form. Reply by email, then create the family account here when they&apos;re ready.</p>
        </div>
      </div>
      <nav className="ve-actions" aria-label="Filter inquiries" style={{ marginBottom: "1rem" }}>
        <Link className="ve-btn ve-btn--small ve-btn--secondary" href="/admin/inquiries" aria-current={!status ? "page" : undefined}>Open</Link>
        {Object.entries(INQUIRY_STATUS).map(([k, v]) => (
          <Link key={k} className="ve-btn ve-btn--small ve-btn--secondary" href={`/admin/inquiries?status=${k}`} aria-current={status === k ? "page" : undefined}>{v}</Link>
        ))}
      </nav>
      <Flash ok={sp.ok} error={sp.error} />
      {rows.length === 0 ? <p className="ve-empty">No inquiries here.</p> : (
        <ul className="ve-threads" data-testid="inquiries">
          {rows.map((r) => (
            <li key={r.id} className={r.status === "new" ? "is-unread" : undefined}>
              <Link href={`/admin/inquiries/${r.id}`}>
                <span className="ve-thread-subject">{r.parent_name} <span className={`ve-tag${r.status === "new" ? " ve-tag--draft" : ""}`}>{INQUIRY_STATUS[r.status]}</span></span>
                <span className="ve-meta">{r.children_summary || "Ages not given"}{r.interests ? ` · ${r.interests}` : ""} · {shortDate(r.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
