import type { Metadata } from "next";
import Link from "next/link";
import { Section, SectionHead } from "@/components/ui/Section";
import styles from "../inquiry/inquiry.module.css";

export const metadata: Metadata = { title: "Sign In" };

/*
  Sign-in entry point only. There is deliberately no username or password
  field: authentication is not built, and a fake form would invite people
  to type real credentials. See docs/ARCHITECTURE.md, "Authentication".
*/
export default function SignInPage() {
  return (
    <Section ground="sage" labelledBy="signin-title">
      <div className={styles.grid}>
        <SectionHead
          as="h1"
          eyebrow="Family portal"
          titleId="signin-title"
          title={
            <>
              Sign in to <em>your village</em>
            </>
          }
          lede="Members will sign in here to see their weekly plan, their child's My Explorer profile and messages from Bianca and Alex."
        />
        <div className={`ve-card ${styles.formCard}`} style={{ display: "grid", gap: "1.25rem" }}>
          <h2 className="ve-h3">Family accounts aren&apos;t open yet</h2>
          <p className="ve-muted">
            Secure sign-in is being built together with privacy and consent controls. Until that work is finished and reviewed, no
            accounts can be created and no information about children is collected.
          </p>
          <div className="ve-actions">
            <button type="button" className="ve-btn" disabled aria-describedby="signin-note">
              Sign In
            </button>
            <Link href="/inquiry" className="ve-btn ve-btn--secondary">
              Tell Me About Your Family
            </Link>
          </div>
          <p id="signin-note" className="ve-hint">
            Sign-in is not available in this development build.
          </p>
        </div>
      </div>
    </Section>
  );
}
