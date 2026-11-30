import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { shortDate } from "@/lib/lesson";
import { supportRequestAction } from "@/app/portal/resource-actions";
import { SUPPORT_CATEGORY, SUPPORT_STATUS as STATUS } from "@/lib/support";

export const metadata = { title: "Technical help" };

/* Technical requests go to the technical team, who don't see family records.
   Questions about a child belong in Messages instead. */
export default async function Support({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireFamilySession();
  const mine = await asUser(asSessionUser(s), async (q) => (await q.query<{ id: string; category: string; summary: string; status: string; staff_note: string; created_at: string }>(
    "select id, category, summary, status, staff_note, created_at::text from support_requests where requester_id = auth.uid() order by created_at desc limit 20")).rows);
  return (
    <div className="ve-stack" style={{ maxWidth: "40rem" }}>
      <div className="ve-page-head"><div><h1>Technical help</h1>
        <p className="ve-muted">For sign-in trouble or something not working. For anything about a child&apos;s learning, use Messages.</p></div></div>
      <Flash ok={sp.ok} error={sp.error} />
      <form action={supportRequestAction} className="ve-card ve-box ve-stack-sm">
        <div className="ve-field"><label className="ve-label" htmlFor="sr-cat">What is it about?</label>
          <select id="sr-cat" name="category" className="ve-select" required>
            {Object.entries(SUPPORT_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        <div className="ve-field"><label className="ve-label" htmlFor="sr-sum">In a few words</label>
          <input id="sr-sum" name="summary" className="ve-input" required minLength={5} maxLength={200} /></div>
        <div className="ve-field"><label className="ve-label" htmlFor="sr-det">Details (optional)</label>
          <textarea id="sr-det" name="details" className="ve-textarea" maxLength={3000} /></div>
        <p className="ve-hint">Please don&apos;t include children&apos;s names, health details or photos. The technical team can&apos;t see family records and doesn&apos;t need them.</p>
        <div className="ve-actions"><button className="ve-btn" type="submit">Send</button></div>
      </form>
      {mine.length > 0 && (
        <section className="ve-card ve-box" aria-labelledby="mine-h">
          <h2 id="mine-h">Your requests</h2>
          <ul className="ve-list" data-testid="my-support">
            {mine.map((r) => (
              <li key={r.id}>
                <p><strong>{r.summary}</strong> <span className="ve-tag">{STATUS[r.status]}</span></p>
                <p className="ve-meta">{SUPPORT_CATEGORY[r.category]} · {shortDate(r.created_at)}</p>
                {r.staff_note && <p className="ve-staff-reply"><strong>Technical team: </strong>{r.staff_note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
