import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Section, SectionHead } from "@/components/ui/Section";
import { InquiryForm } from "@/components/forms/InquiryForm";
import { currentSession, homeFor } from "@/lib/auth/session";
import { inquiriesOpen, inquiryStamp } from "@/lib/inquiry";
import styles from "../inquiry/inquiry.module.css";

/*
  Sign up. Accounts stay invitation-only (no self-service account creation):
  signing up means sending the family inquiry. Bianca and Alex review it, and
  an approved family receives an invitation email that creates the account.
*/

export const metadata: Metadata = { title: "Join the Village" };
export const dynamic = "force-dynamic";

const steps = [
  { title: "Tell us about your family", body: "A few quick questions below. No account or password needed yet." },
  { title: "Bianca and Alex reply", body: "They read every sign-up and reply by email, usually within two working days." },
  { title: "Accept your invitation", body: "Once your family is approved, an email invitation creates your account." },
  { title: "Sign in with a code", body: "No password to remember: we email you a 6-digit code each time." },
];

export default async function SignUpPage() {
  const s = await currentSession();
  if (s) redirect(homeFor(s));
  return (
    <Section ground="parchment" labelledBy="signup-title">
      <div className={styles.grid}>
        <div className={styles.intro}>
          <SectionHead
            as="h1"
            eyebrow="Join the Village"
            titleId="signup-title"
            title={
              <>
                Join <em>Village Explorers</em>
              </>
            }
            lede="Joining starts with a short inquiry, not a payment or an account. Tell us a little about your week and Bianca and Alex will take it from there."
          />
          <ol className="ve-signup-steps">
            {steps.map((step) => (
              <li key={step.title}>
                <strong>{step.title}</strong>
                <span>{step.body}</span>
              </li>
            ))}
          </ol>
          <p className="ve-muted">
            Already have an account? <Link className="ve-textlink" href="/sign-in">Sign in</Link>
          </p>
        </div>
        <div className={`ve-card ${styles.formCard}`}>
          {inquiriesOpen() ? <InquiryForm stamp={inquiryStamp()} /> : (
            <div className="ve-notice" role="note">
              <p><strong>Sign-ups aren&apos;t open yet.</strong> We&apos;re getting everything ready for families. Please check back soon.</p>
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
