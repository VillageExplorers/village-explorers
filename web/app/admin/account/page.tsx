import { Submit } from "@/components/app/Submit";
import { asSessionUser, requireStaff } from "@/lib/auth/session";
import { signOutAction, signOutEverywhereAction } from "@/app/(public)/sign-in/actions";
import { asUser } from "@/lib/db/server";
import { Flash } from "@/components/app/Flash";
import { KINDS, preferences } from "@/lib/notifications";
import { staffSavePreferencesAction } from "../resource-actions";

export const metadata = { title: "Account" };

export default async function AdminAccount({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await requireStaff();
  const prefs = await asUser(asSessionUser(s), (q) => preferences(q, "staff"));
  return (
    <>
      <div className="ve-page-head"><div><h1>Your account</h1><p className="ve-muted">Signed in as {s.displayName ?? s.email}.</p></div></div>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="ve-grid">
        <section className="ve-card ve-box">
          <h2>Sign-in</h2>
          <dl className="ve-dl">
            <dt>Email</dt><dd>{s.email}</dd>
            <dt>Role</dt><dd>{s.technical ? "Technical administrator" : s.staffRole}</dd>
            <dt>Two-step sign-in</dt><dd>On (authenticator app)</dd>
          </dl>
          <p className="ve-muted">Team sessions end after 2 hours without activity and after 12 hours in total.</p>
          <div className="ve-actions">
            <form action={signOutAction}><Submit className="ve-btn ve-btn--secondary">Sign out</Submit></form>
            <form action={signOutEverywhereAction}><Submit className="ve-btn ve-btn--secondary">Sign out on every device</Submit></form>
          </div>
        </section>
        <section className="ve-card ve-box" id="notifications" aria-labelledby="np-h">
          <h2 id="np-h">Notifications</h2>
          <form action={staffSavePreferencesAction} className="ve-stack-sm">
            {prefs.map((p) => (
              <fieldset key={p.kind} className="ve-row">
                <legend className="ve-label">{KINDS[p.kind].label}</legend>
                <label className="ve-check"><input type="checkbox" name={`in_app_${p.kind}`} defaultChecked={p.in_app} /> In the portal</label>
                <label className="ve-check"><input type="checkbox" name={`email_${p.kind}`} defaultChecked={p.email} /> Email (held until email is switched on)</label>
              </fieldset>
            ))}
            <div className="ve-actions"><Submit className="ve-btn ve-btn--small ve-btn--secondary">Save</Submit></div>
          </form>
        </section>
        <section className="ve-card ve-box">
          <h2>What you can see</h2>
          <p>You see records only for families you&apos;re assigned to, and only while signed in with two-step sign-in. {s.technical ? "Technical administration covers platform health and support requests, not family records." : s.staffRole === "educator" ? "Ask an admin to assign you to a family." : "Admins can see the family directory and assign themselves with a recorded reason."}</p>
        </section>
      </div>
    </>
  );
}
