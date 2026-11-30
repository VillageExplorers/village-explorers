import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { myChildren } from "@/lib/family";
import { longDate } from "@/lib/lesson";
import { signOutAction, signOutEverywhereAction } from "@/app/(public)/sign-in/actions";
import { cancelDeletionAction, recordConsentAction, requestDeletionAction, updateNameAction } from "@/app/portal/actions";
import { cancelMembershipAction, resumeMembershipAction, savePreferencesAction } from "@/app/portal/resource-actions";
import Link from "next/link";
import { dollars, MEMBERSHIP_STATUS, NO_GUARANTEE, PROVISIONAL_PRICES } from "@/lib/billing";
import { KINDS, preferences } from "@/lib/notifications";

export const metadata = { title: "Account" };

export default async function Account({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireFamilySession();
  const d = await asUser(asSessionUser(s), async (q) => {
    const kids = await myChildren(q, s.userId);
    const families = (await q.query<{ id: string; name: string; role: string; plan: string | null; status: string | null; deletion: string | null }>(
      `select f.id, f.name, fm.role::text, p.name plan, m.status::text,
              (select dr.purge_after::text from deletion_requests dr where dr.family_id = f.id and dr.canceled_at is null and dr.completed_at is null) deletion
       from family_members fm join families f on f.id = fm.family_id
       left join family_memberships m on m.family_id = f.id left join membership_plans p on p.code = m.plan_code
       where fm.user_id = $1 order by f.name`, [s.userId])).rows;
    const consents = [];
    for (const f of families) {
      const storage = (await q.query<{ ok: boolean }>("select consent_granted($1, null, 'photo_storage') ok", [f.id])).rows[0].ok;
      const perChild = [];
      for (const k of kids.filter((k) => k.role === "guardian")) {
        const fam = (await q.query<{ family_id: string }>("select family_id from children where id = $1", [k.id])).rows[0]?.family_id;
        if (fam !== f.id) continue;
        const sharing = (await q.query<{ ok: boolean }>("select consent_granted($1, $2, 'photo_sharing_with_caregivers') ok", [f.id, k.id])).rows[0].ok;
        perChild.push({ id: k.id, first_name: k.first_name, sharing });
      }
      consents.push({ family: f, storage, perChild });
    }
    const memberships = new Map((await q.query<{ family_id: string; plan_code: string; status: string; current_period_end: string | null;
      cancel_at_period_end: boolean; grace_until: string | null; test_mode: boolean; good: boolean }>(
      `select family_id, plan_code, status::text, current_period_end::text, cancel_at_period_end, grace_until::text, test_mode,
              membership_in_good_standing(family_id) good from family_memberships`)).rows.map((m) => [m.family_id, m]));
    const billing = (await q.query<{ family_id: string; kind: string; amount_cents: number | null; description: string; test_mode: boolean; occurred_at: string }>(
      "select family_id, kind, amount_cents, description, test_mode, occurred_at::text from billing_events order by occurred_at desc limit 40")).rows;
    const prefs = await preferences(q, "families");
    return { kids, families, consents, memberships, billing, prefs };
  });

  return (
    <div className="ve-stack" style={{ maxWidth: "52rem" }}>
      <div className="ve-page-head"><div><p className="ve-eyebrow">Account</p><h1>{s.displayName ?? s.email}</h1></div></div>
      <Flash ok={sp.ok} error={sp.error} />

      <section className="ve-card ve-box" aria-labelledby="me-h">
        <h2 id="me-h">You</h2>
        <form action={updateNameAction} className="ve-inline-form">
          <div className="ve-field"><label className="ve-label" htmlFor="nm">Your name</label>
            <input id="nm" name="display_name" className="ve-input" defaultValue={s.displayName ?? ""} required maxLength={80} /></div>
          <button className="ve-btn ve-btn--secondary" type="submit">Save</button>
        </form>
        <dl className="ve-dl"><dt>Email</dt><dd>{s.email}</dd></dl>
        <h3 className="ve-label" style={{ margin: 0, fontFamily: "var(--ve-font-body)" }}>Children you can see</h3>
        <ul className="ve-list">
          {d.kids.map((k) => <li key={k.id}>{k.first_name} · {k.role === "guardian" ? "parent or guardian" : k.relationship}</li>)}
        </ul>
        <div className="ve-actions">
          <form action={signOutAction}><button className="ve-btn ve-btn--secondary" type="submit">Sign out</button></form>
          <form action={signOutEverywhereAction}><button className="ve-btn ve-btn--secondary" type="submit">Sign out on every device</button></form>
        </div>
      </section>

      <section className="ve-card ve-box" aria-labelledby="notif-h" id="notifications">
        <h2 id="notif-h">Notifications</h2>
        <p className="ve-muted">Choose what appears in your notifications. Email isn&apos;t switched on yet: if you tick email, we&apos;ll keep those ready and send nothing until it is.</p>
        <form action={savePreferencesAction} className="ve-stack-sm">
          <ul className="ve-pref-list">
            {d.prefs.map((p) => (
              <li key={p.kind}>
                <p><strong>{KINDS[p.kind].label}</strong><span className="ve-meta" style={{ display: "block" }}>{KINDS[p.kind].help}</span></p>
                <div className="ve-row" style={{ justifyContent: "flex-start" }}>
                  <label className="ve-check"><input type="checkbox" name={`in_app_${p.kind}`} defaultChecked={p.in_app} /> In the portal</label>
                  <label className="ve-check"><input type="checkbox" name={`email_${p.kind}`} defaultChecked={p.email} /> Email (later)</label>
                </div>
              </li>
            ))}
          </ul>
          <div className="ve-actions"><button className="ve-btn ve-btn--secondary" type="submit">Save notification choices</button></div>
        </form>
        <p className="ve-meta">Trouble signing in or something not working? <Link className="ve-textlink" href="/portal/support">Ask for technical help</Link>.</p>
      </section>

      {d.consents.map(({ family: f, storage, perChild }) => (
        <section key={f.id} className="ve-card ve-box" aria-labelledby={`f-${f.id}`}>
          <h2 id={`f-${f.id}`}>{f.name}</h2>
          <p className="ve-meta">{f.role === "account_holder" ? "You're the account holder" : "You're a guardian on this account"}{f.plan ? ` · ${f.plan} (${f.status})` : ""}</p>

          {(() => {
            const m = d.memberships.get(f.id);
            const price = m ? PROVISIONAL_PRICES[m.plan_code] : null;
            const history = d.billing.filter((b) => b.family_id === f.id);
            return (
              <div className="ve-stack-sm" id="membership" data-testid="membership">
                <h3 className="ve-label" style={{ margin: 0, fontFamily: "var(--ve-font-body)" }}>Membership</h3>
                {!m ? <p className="ve-muted">No membership is set up yet.</p> : (
                  <>
                    <p>
                      <strong>{price?.label ?? m.plan_code}</strong>{price ? ` · ${price.includes}` : ""} · <span className="ve-tag">{MEMBERSHIP_STATUS[m.status] ?? m.status}</span>
                      {m.test_mode && <span className="ve-tag ve-tag--draft" style={{ marginLeft: 6 }}>Test mode: no real payments</span>}
                    </p>
                    <p className="ve-meta">Prices are provisional and not yet confirmed.{m.current_period_end ? ` Current period ends ${longDate(m.current_period_end)}.` : ""}</p>
                    {m.status === "past_due" && (
                      <p className="ve-notice" role="note">{m.good
                        ? `A payment didn't go through. Weekly resources stay on until ${m.grace_until ? longDate(m.grace_until) : "the grace period ends"}.`
                        : "The payment grace period has ended, so weekly resources are paused."} Your child&apos;s plans, forms, documents and messages stay available either way.</p>
                    )}
                    {f.role === "account_holder" && m.status !== "canceled" && (m.cancel_at_period_end ? (
                      <form action={resumeMembershipAction} className="ve-stack-sm">
                        <input type="hidden" name="family_id" value={f.id} />
                        <p>Renewal is stopped. The membership ends when this period does.</p>
                        <div className="ve-actions"><button className="ve-btn ve-btn--small" type="submit">Keep my membership</button></div>
                      </form>
                    ) : (
                      <details>
                        <summary className="ve-linkbtn">Cancel membership</summary>
                        <form action={cancelMembershipAction} className="ve-stack-sm" style={{ marginTop: "0.75rem" }} data-testid="cancel-membership">
                          <input type="hidden" name="family_id" value={f.id} />
                          <p className="ve-muted">{NO_GUARANTEE}</p>
                          <p>Cancelling stops the next renewal. You keep access until the end of this period, and your records stay available afterwards.</p>
                          <label className="ve-check"><input type="checkbox" name="confirm" /> Stop renewing this membership</label>
                          <div className="ve-actions"><button className="ve-btn ve-btn--small ve-btn--secondary" type="submit">Cancel membership</button></div>
                        </form>
                      </details>
                    ))}
                    {f.role === "account_holder" && (
                      <details>
                        <summary className="ve-linkbtn">Billing history</summary>
                        {history.length === 0 ? <p className="ve-meta">Nothing yet.</p> : (
                          <ul className="ve-list" data-testid="billing-history">
                            {history.map((b, i) => (
                              <li key={i}><p>{b.description || b.kind.replace(/_/g, " ")}{b.amount_cents != null ? ` · ${dollars(b.amount_cents)}` : ""}</p>
                                <p className="ve-meta">{longDate(b.occurred_at)}{b.test_mode ? " · test mode" : ""}</p></li>
                            ))}
                          </ul>
                        )}
                      </details>
                    )}
                  </>
                )}
              </div>
            );
          })()}

          <h3 className="ve-label" style={{ margin: 0, fontFamily: "var(--ve-font-body)" }}>Photo permissions</h3>
          <p className="ve-muted">Changes apply immediately and are kept in your consent history. Turning photos off hides every photo, even from you, until you turn it back on.</p>
          <form action={recordConsentAction} className="ve-row">
            <input type="hidden" name="family_id" value={f.id} />
            <input type="hidden" name="type" value="photo_storage" />
            <input type="hidden" name="granted" value={storage ? "false" : "true"} />
            <span>Keep photos with Village Explorers: <strong>{storage ? "On" : "Off"}</strong></span>
            <button className="ve-btn ve-btn--small ve-btn--secondary" type="submit">{storage ? "Turn off" : "Turn on"}</button>
          </form>
          {perChild.map((c) => (
            <form key={c.id} action={recordConsentAction} className="ve-row">
              <input type="hidden" name="family_id" value={f.id} />
              <input type="hidden" name="child_id" value={c.id} />
              <input type="hidden" name="type" value="photo_sharing_with_caregivers" />
              <input type="hidden" name="granted" value={c.sharing ? "false" : "true"} />
              <span>Share {c.first_name}&apos;s photos with caregivers: <strong>{c.sharing ? "On" : "Off"}</strong></span>
              <button className="ve-btn ve-btn--small ve-btn--secondary" type="submit">{c.sharing ? "Turn off" : "Turn on"}</button>
            </form>
          ))}

          <h3 className="ve-label" style={{ margin: 0, fontFamily: "var(--ve-font-body)" }}>Your data</h3>
          <p className="ve-muted">Download everything you can see for this family as a file. Membership changes never remove access to your existing records.</p>
          <p><a className="ve-btn ve-btn--small ve-btn--secondary" href={`/api/families/${f.id}/export`}>Download a copy</a></p>
          {f.role === "account_holder" && (f.deletion ? (
            <form action={cancelDeletionAction} className="ve-stack-sm">
              <input type="hidden" name="family_id" value={f.id} />
              <p className="ve-flash ve-flash--error">This family&apos;s records are scheduled for permanent deletion on {longDate(f.deletion)}.</p>
              <div className="ve-actions"><button className="ve-btn ve-btn--small" type="submit">Cancel deletion</button></div>
            </form>
          ) : (
            <details>
              <summary className="ve-linkbtn">Delete this family&apos;s records</summary>
              <form action={requestDeletionAction} className="ve-stack-sm" style={{ marginTop: "0.75rem" }}>
                <input type="hidden" name="family_id" value={f.id} />
                <p>Everything for this family, including children&apos;s profiles, plans, notes, photos and documents, will be permanently deleted after 30 days. You can cancel until then. A record that a deletion happened is kept, without any details.</p>
                <label className="ve-check"><input type="checkbox" name="confirm" /> I understand this can&apos;t be undone after 30 days</label>
                <div className="ve-actions"><button className="ve-btn ve-btn--small ve-btn--secondary" type="submit">Request deletion</button></div>
              </form>
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
