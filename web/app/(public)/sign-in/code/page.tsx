import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/app/AuthCard";
import { CodeForm } from "@/components/auth/AuthForms";
import { PENDING_EMAIL_COOKIE } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Enter your code" };

export default async function CodePage() {
  const email = (await cookies()).get(PENDING_EMAIL_COOKIE)?.value;
  if (!email) redirect("/sign-in");
  return (
    <AuthCard
      title="Check your email"
      lede={<p>If <strong>{email}</strong> has a Village Explorers account, a code is on its way. It works once and expires in 10 minutes.</p>}
      footer={<p><Link className="ve-textlink" href="/sign-in">Use a different email or send a new code</Link></p>}
    >
      <CodeForm />
    </AuthCard>
  );
}
