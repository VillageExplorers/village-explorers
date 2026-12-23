import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOutAction } from "@/app/(public)/sign-in/actions";
import { AuthCard } from "@/components/app/AuthCard";
import { currentSession, homeFor } from "@/lib/auth/session";

export const metadata: Metadata = { title: "No access" };

/* Someone whose team access ended (or wasn't claimed in time) and who has no family portal either. */
export default async function NoAccessPage() {
  const s = await currentSession();
  if (!s) redirect("/sign-in");
  if (!s.formerStaff) redirect(homeFor(s));
  return (
    <AuthCard
      eyebrow="Team sign-in"
      title="Your team access isn't active"
      lede={<p>You&apos;re signed in as <strong>{s.email}</strong>, but this account can&apos;t open the admin portal right now. New team accounts need to be set up within 7 days. Ask Bianca or Alex to restore your access.</p>}
    >
      <form action={signOutAction}><button className="ve-btn" type="submit">Sign out</button></form>
    </AuthCard>
  );
}
