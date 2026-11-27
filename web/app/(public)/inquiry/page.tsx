import type { Metadata } from "next";
import { Section, SectionHead } from "@/components/ui/Section";
import { InquiryForm } from "@/components/forms/InquiryForm";
import { WoodlandScene } from "@/components/illustrations/Woodland";
import styles from "./inquiry.module.css";

export const metadata: Metadata = { title: "Family Inquiry" };

export default function InquiryPage() {
  return (
    <Section ground="parchment" labelledBy="inquiry-title">
      <div className={styles.grid}>
        <div className={styles.intro}>
          <SectionHead
            as="h1"
            eyebrow="Family inquiry"
            titleId="inquiry-title"
            title={
              <>
                Tell us about <em>your family</em>
              </>
            }
            lede="A few quick questions about your week. We'll use them to tell you which membership fits, once memberships open."
          />
          <WoodlandScene className={styles.art} />
        </div>
        <div className={`ve-card ${styles.formCard}`}>
          <InquiryForm />
        </div>
      </div>
    </Section>
  );
}
