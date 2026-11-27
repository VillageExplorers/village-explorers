import type { Metadata } from "next";
import { AuthCard } from "@/components/app/AuthCard";
import { LinkForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Continue signing in" };

/* The emailed link opens this page; signing in needs a button press so that
   email scanners which open links automatically can't use up the link. */
export default async function LinkPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return (
    <AuthCard title="Continue signing in" lede={<p>Press the button to finish signing in on this device.</p>}>
      <LinkForm token={t ?? ""} />
    </AuthCard>
  );
}
