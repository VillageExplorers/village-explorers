import { requireStaff } from "@/lib/auth/session";
import { signOutAction, signOutEverywhereAction } from "@/app/(public)/sign-in/actions";

export const metadata = { title: "Account" };

export default async function AdminAccount() {
  const s = await requireStaff();
  return (
    <>
      <div className="ve-page-head"><div><p className="ve-eyebrow">Account</p><h1>{s.displayName ?? s.email}</h1></div></div>
      <div className="ve-grid">
        <section className="ve-card ve-box">
          <h2>Sign-in</h2>
          <dl className="ve-dl">
            <dt>Email</dt><dd>{s.email}</dd>
            <dt>Role</dt><dd>{s.staffRole}</dd>
            <dt>Two-step sign-in</dt><dd>On (authenticator app)</dd>
          </dl>
          <p className="ve-muted">Team sessions end after 2 hours without activity and after 12 hours in total.</p>
          <div className="ve-actions">
            <form action={signOutAction}><button className="ve-btn ve-btn--secondary" type="submit">Sign out</button></form>
            <form action={signOutEverywhereAction}><button className="ve-btn ve-btn--secondary" type="submit">Sign out on every device</button></form>
          </div>
        </section>
        <section className="ve-card ve-box">
          <h2>What you can see</h2>
          <p>You see records only for families you&apos;re assigned to, and only while signed in with two-step sign-in. {s.staffRole === "educator" ? "Ask an admin to assign you to a family." : "Admins can see the family directory and assign themselves with a recorded reason."}</p>
        </section>
      </div>
    </>
  );
}
