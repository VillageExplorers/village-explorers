import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/app/AuthCard";
import { InviteAcceptForm, InviteStartForm } from "@/components/auth/AuthForms";
import { previewInvitation } from "@/lib/auth/service";
import { currentSession } from "@/lib/auth/session";
import { signOutAction } from "@/app/(public)/sign-in/actions";

export const metadata: Metadata = { title: "Your invitation", robots: { index: false, follow: false } };

const kindLabel: Record<string, string> = {
  account_holder: "as the account holder for a family",
  co_guardian: "as a parent or guardian",
  caregiver: "as a caregiver",
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await previewInvitation(token);
  const s = await currentSession();

  if (inv.status !== "valid") {
    return (
      <AuthCard title="This invitation can't be used" lede={<p>It may have expired, already been accepted, or been withdrawn. Ask whoever invited you to send a new one.</p>}>
        <div className="ve-actions"><Link className="ve-btn ve-btn--secondary" href="/sign-in">Go to sign in</Link></div>
      </AuthCard>
    );
  }
  if (s && s.email.toLowerCase() === inv.email) {
    return (
      <AuthCard eyebrow="Invitation" title="Welcome to Village Explorers"
        lede={<p>You&apos;ve been invited {kindLabel[inv.kind ?? "caregiver"]}. You&apos;ll only see the children and information you&apos;ve been given access to.</p>}>
        <InviteAcceptForm token={token} suggestedName={s.displayName ?? ""} />
      </AuthCard>
    );
  }
  if (s) {
    return (
      <AuthCard title="This invitation is for a different email" lede={<p>You&apos;re signed in as {s.email}. Sign out, then open the invitation link again.</p>}>
        <form action={signOutAction}><button className="ve-btn" type="submit">Sign out</button></form>
      </AuthCard>
    );
  }
  return (
    <AuthCard eyebrow="Invitation" title="You've been invited"
      lede={<p>This invitation was sent to <strong>{inv.email}</strong> {kindLabel[inv.kind ?? "caregiver"]}. To accept, confirm that address with a one-time code.</p>}>
      <InviteStartForm token={token} />
    </AuthCard>
  );
}
