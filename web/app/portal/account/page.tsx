import { Flash } from "@/components/app/Flash";
import { asSessionUser, requireFamilySession } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { myChildren } from "@/lib/family";
import { longDate } from "@/lib/lesson";
import { signOutAction, signOutEverywhereAction } from "@/app/(public)/sign-in/actions";
import { cancelDeletionAction, recordConsentAction, requestDeletionAction, updateNameAction } from "@/app/portal/actions";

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
    return { kids, families, consents };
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

      {d.consents.map(({ family: f, storage, perChild }) => (
        <section key={f.id} className="ve-card ve-box" aria-labelledby={`f-${f.id}`}>
          <h2 id={`f-${f.id}`}>{f.name}</h2>
          <p className="ve-meta">{f.role === "account_holder" ? "You're the account holder" : "You're a guardian on this account"}{f.plan ? ` · ${f.plan} (${f.status})` : ""}</p>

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
