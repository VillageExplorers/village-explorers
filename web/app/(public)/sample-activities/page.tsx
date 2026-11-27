import type { Metadata } from "next";
import { SampleActivity } from "@/components/home/SampleActivity";
import { InquiryCta } from "@/components/home/sections";
import { Section, Placeholder } from "@/components/ui/Section";

export const metadata: Metadata = { title: "Sample Activities" };

export default function SampleActivitiesPage() {
  return (
    <>
      <SampleActivity asPage />
      <Section ground="sage" hill={1} labelledBy="more-title">
        <h2 id="more-title" className="ve-h2">
          More activities <em>on the way</em>
        </h2>
        <div style={{ marginTop: "1.5rem", maxWidth: "40rem" }}>
          <Placeholder>
            Further sample activities will come from the learning library once Bianca and Alex have written and approved them.
          </Placeholder>
        </div>
      </Section>
      <InquiryCta />
    </>
  );
}
