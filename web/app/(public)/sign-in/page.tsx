import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/app/AuthCard";
import { EmailForm } from "@/components/auth/AuthForms";
import { currentSession, homeFor } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign In" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; signed_out?: string }> }) {
  const { next, signed_out } = await searchParams;
  const s = await currentSession();
  if (s && !signed_out) redirect(homeFor(s));
  return (
    <AuthCard
      eyebrow="Families, caregivers and the Village Explorers team"
      title="Sign in"
      lede={<p>No password to remember. We&apos;ll email you a 6-digit code and a one-time link.</p>}
      footer={
        <>
          <p>New to Village Explorers? <Link className="ve-textlink" href="/sign-up">Sign up</Link>. Accounts are created by invitation once your family is approved.</p>
          <p>Can&apos;t reach your email any more? Contact the Village Explorers team and we&apos;ll verify you another way before changing it.</p>
        </>
      }
    >
      {signed_out && (
        <p className="ve-notice" role="status">
          {signed_out === "all" ? "You've been signed out on every device." : "You've been signed out."}
        </p>
      )}
      <EmailForm next={next} />
    </AuthCard>
  );
}
