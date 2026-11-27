import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/app/AuthCard";
import { MfaForm } from "@/components/auth/AuthForms";
import { mfaStatus } from "@/lib/auth/service";
import { currentSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Two-step sign-in" };

export default async function MfaPage() {
  const s = await currentSession();
  if (!s) redirect("/sign-in?next=/admin");
  if (!s.staffRole) redirect("/portal");
  if (s.aal === "aal2") redirect("/admin");
  if ((await mfaStatus(s.userId)) !== "verified") redirect("/sign-in/mfa/setup");
  return (
    <AuthCard
      eyebrow="Team sign-in"
      title="One more step"
      lede={<p>Team accounts can see family records, so they need a code from your authenticator app as well as your email.</p>}
      footer={<p>Lost your phone? <Link className="ve-textlink" href="/sign-in/mfa/recover">Use a recovery code</Link></p>}
    >
      <MfaForm />
    </AuthCard>
  );
}
