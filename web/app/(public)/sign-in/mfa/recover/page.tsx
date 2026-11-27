import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/app/AuthCard";
import { RecoveryForm } from "@/components/auth/AuthForms";
import { currentSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Use a recovery code" };

export default async function RecoverPage() {
  const s = await currentSession();
  if (!s?.staffRole) redirect("/sign-in?next=/admin");
  return (
    <AuthCard
      eyebrow="Team sign-in"
      title="Use a recovery code"
      lede={<p>A recovery code removes your old authenticator, signs out your other devices, and takes you to set up a new one.</p>}
    >
      <RecoveryForm />
    </AuthCard>
  );
}
