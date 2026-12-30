import { notFound } from "next/navigation";
import { Submit } from "@/components/app/Submit";
import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { shortDate } from "@/lib/lesson";
import { databaseChecks, settingsChecks, type Check, type Health } from "@/lib/ops";
import { SUPPORT_CATEGORY, SUPPORT_STATUS } from "@/lib/support";
import { emailReadiness } from "@/lib/notifyEmail";
import { cleanupFilesAction, updateSupportAction } from "../resource-actions";

export const metadata = { title: "Health and support" };

type Support = { id: string; category: string; summary: string; details: string; status: string; staff_note: string; created_at: string; who: string };
type Readiness = { production: boolean; fictional_accounts: number; sample_resources: number; sample_forms: number; unconfirmed_plans: number; staff_without_mfa: number; owners: number };

const ICON = { ok: "✓", warn: "!", bad: "✕" };
const Source = ({ kind }: { kind: "connected" | "unavailable" }) => (
  <span className={`ve-source ve-source--${kind}`}>{kind === "connected" ? "Connected" : "Not connected"}</span>
);
const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function Checks({ items }: { items: Check[] }) {
  return (
    <ul className="ve-health">
      {items.map((c) => (
        <li key={c.label} className={c.level}>
          <span className="dot" aria-hidden="true">{ICON[c.level]}</span>
          <span><span className="ve-sr-only">{c.level === "ok" ? "Good: " : c.level === "warn" ? "Note: " : "Problem: "}</span>{c.label}{c.detail ? <span className="ve-meta" style={{ display: "block" }}>{c.detail}</span> : null}</span>
        </li>
      ))}
    </ul>
  );
}

/*
  Technical administration, kept apart from running the business: platform
  health, usage, launch readiness, file clean-up and support requests. Nothing
  here opens a family's records, and no credential is ever displayed.
*/
export default async function Technical({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const started = Date.now();
  const d = await asUser(asSessionUser(s), async (q) => {
    if (!(await q.query<{ t: boolean }>("select is_technical() t")).rows[0]?.t) return null;
    const health = (await q.query<{ h: Health & { database_bytes?: number; stored_files?: number; held_notification_emails?: number } }>("select ops_health() h")).rows[0].h;
    const latency = Date.now() - started;
    const readiness = (await q.query<{ r: Readiness }>("select production_readiness() r")).rows[0].r;
    const support = (await q.query<Support>(
      `select r.id, r.category, r.summary, r.details, r.status, r.staff_note, r.created_at::text, coalesce(p.display_name, 'Someone') who
       from support_requests r left join profiles p on p.id = r.requester_id order by r.status = 'resolved', r.created_at desc limit 30`)).rows;
    return { health, latency, readiness, support };
  });
  if (!d) notFound();
  const checks = [...settingsChecks(), ...databaseChecks(d.health, d.latency)];
  const email = emailReadiness();
  const r = d.readiness;
  const blockers: Check[] = [
    { level: r.fictional_accounts ? "warn" : "ok", label: `${r.fictional_accounts} fictional test account${r.fictional_accounts === 1 ? "" : "s"}`, detail: r.fictional_accounts ? "Expected in development. A production database refuses them." : undefined },
    { level: r.sample_resources + r.sample_forms ? "warn" : "ok", label: `${r.sample_resources + r.sample_forms} sample item${r.sample_resources + r.sample_forms === 1 ? "" : "s"} waiting for founder review`, detail: "Approve, replace or archive them in Content review." },
    { level: r.unconfirmed_plans ? "warn" : "ok", label: `${r.unconfirmed_plans} membership plan${r.unconfirmed_plans === 1 ? "" : "s"} not yet approved by Bianca and Alex` },
    { level: r.staff_without_mfa ? "bad" : "ok", label: r.staff_without_mfa ? `${r.staff_without_mfa} team member${r.staff_without_mfa === 1 ? "" : "s"} without two-step sign-in` : "Every team member uses two-step sign-in" },
    { level: r.owners ? "ok" : "warn", label: r.owners ? `${r.owners} owner account${r.owners === 1 ? "" : "s"}` : "No owner account yet", detail: r.owners ? undefined : "Bianca's and Alex's accounts should have the owner role before launch." },
  ];

  return (
    <>
      <div className="ve-page-head">
        <div>
          <p className="ve-eyebrow">Technical administration</p>
          <h1>Health and support</h1>
          <p className="ve-muted">Is the platform working, what is it using, is it ready for launch, and who needs technical help. Nothing on this page opens a family&apos;s records.</p>
        </div>
      </div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-stack">
        <div className="ve-grid">
          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="health-h" data-testid="health">
            <header><h2 id="health-h">Health</h2><Source kind="connected" /></header>
            <Checks items={checks} />
          </section>
          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="ready-h" data-testid="readiness">
            <header><h2 id="ready-h">Launch readiness</h2><Source kind="connected" /></header>
            <p className="ve-muted">{r.production ? "This is the production database." : "This is a test environment; fictional records belong here."}</p>
            <Checks items={blockers} />
          </section>
        </div>

        <div className="ve-grid">
          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="infra-h" id="infrastructure">
            <header><h2 id="infra-h">Infrastructure usage</h2><Source kind="connected" /></header>
            <dl className="ve-dl">
              <div><dt>Database size</dt><dd>{d.health.database_bytes != null ? mb(Number(d.health.database_bytes)) : "unknown"}</dd></div>
              <div><dt>Stored files</dt><dd>{d.health.stored_files ?? 0}</dd></div>
              <div><dt>Database response</dt><dd>{d.latency} ms</dd></div>
              <div><dt>Notification emails held</dt><dd>{d.health.held_notification_emails ?? 0} · {email.reason}</dd></div>
            </dl>
            <p className="ve-meta"><Source kind="unavailable" /> Hosting bandwidth, function usage and Supabase plan limits appear here once the hosted accounts exist and a read-only usage key is approved. No keys are ever shown on this page.</p>
          </section>
          <section className="ve-card ve-box ve-stack-sm" aria-labelledby="clean-h" id="cleanup">
            <header><h2 id="clean-h">Unsent form files</h2></header>
            <p className="ve-muted">Files people attached to a form but then replaced or never sent. Each is deleted after two days unless a saved draft still uses it. A file that was sent is never touched.</p>
            <form action={cleanupFilesAction}><Submit className="ve-btn ve-btn--small ve-btn--secondary">Clean up now</Submit></form>
            <p className="ve-meta">Once hosted, a daily scheduled job runs the same clean-up (see the deployment runbook).</p>
          </section>
        </div>

        <section className="ve-card ve-box ve-stack-sm" aria-labelledby="sup-h" id="support">
          <header><h2 id="sup-h">Technical support requests</h2><Source kind="connected" /></header>
          <p className="ve-muted">Sent from the family portal. They describe a problem, not a child; the technical team doesn&apos;t see family records.</p>
          {d.support.length === 0 ? <p className="ve-empty">No requests. Families send them from More → Technical help.</p> : (
            <ul className="ve-list" data-testid="support-requests">
              {d.support.map((x) => (
                <li key={x.id}>
                  <p><strong>{x.summary}</strong> <span className={`ve-tag${x.status === "resolved" ? " ve-tag--forest" : ""}`}>{SUPPORT_STATUS[x.status]}</span></p>
                  <p className="ve-meta">{SUPPORT_CATEGORY[x.category]} · {x.who} · {shortDate(x.created_at)}</p>
                  {x.details && <p className="ve-muted">{x.details}</p>}
                  <form action={updateSupportAction} className="ve-inline-form">
                    <input type="hidden" name="id" value={x.id} />
                    <div className="ve-field"><label className="ve-label" htmlFor={`ss-${x.id}`}>Status</label>
                      <select id={`ss-${x.id}`} name="status" className="ve-select" defaultValue={x.status}>{Object.entries(SUPPORT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                    <div className="ve-field" style={{ flex: 1 }}><label className="ve-label" htmlFor={`sn-${x.id}`}>Reply the family will see</label>
                      <input id={`sn-${x.id}`} name="note" className="ve-input" defaultValue={x.staff_note} maxLength={2000} /></div>
                    <Submit className="ve-btn ve-btn--small ve-btn--secondary">Save</Submit>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
