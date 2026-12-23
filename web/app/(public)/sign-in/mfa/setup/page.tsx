import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/app/AuthCard";
import { MfaSetupForm } from "@/components/auth/AuthForms";
import { QrCode } from "@/components/auth/QrCode";
import { beginMfaEnrollment, mfaStatus } from "@/lib/auth/service";
import { currentSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Set up two-step sign-in" };

export default async function MfaSetupPage() {
  const s = await currentSession();
  if (!s) redirect("/sign-in?next=/admin");
  if (!s.staffRole) redirect("/portal");
  if ((await mfaStatus(s.userId)) === "verified") redirect(s.aal === "aal2" ? "/admin" : "/sign-in/mfa");
  const { secret, uri } = await beginMfaEnrollment(s);
  const grouped = secret.match(/.{1,4}/g)!.join(" ");
  return (
    <AuthCard
      eyebrow="Team sign-in"
      title="Set up two-step sign-in"
      lede={<p>This is required for every Village Explorers team account. Use an authenticator app such as 1Password, Google Authenticator or Microsoft Authenticator.</p>}
    >
      <ol className="ve-steps">
        <li>
          In your authenticator app, choose <strong>add account</strong>, then scan this picture.
          <QrCode value={uri} label="QR code for your authenticator app" />
        </li>
        <li>
          Can&apos;t scan it? Choose <strong>enter a setup key</strong> instead and type this time-based key:
          <code className="ve-key" data-testid="mfa-secret" data-secret={secret}>{grouped}</code>
          <details><summary>Setup link for apps that accept one</summary><code className="ve-key ve-key--small">{uri}</code></details>
        </li>
        <li>Type the 6-digit code the app shows.</li>
      </ol>
      <MfaSetupForm />
    </AuthCard>
  );
}
