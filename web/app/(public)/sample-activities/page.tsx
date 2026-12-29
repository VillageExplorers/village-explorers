import type { Metadata } from "next";
import { SampleActivity } from "@/components/home/SampleActivity";
import { InquiryCta } from "@/components/home/sections";
import { Section, Placeholder } from "@/components/ui/Section";
import { siteContent } from "@/lib/site/content";
import styles from "@/components/home/home.module.css";

export const metadata: Metadata = { title: "Sample Activities" };

export default async function SampleActivitiesPage() {
  const { sample_activities: sample } = await siteContent();
  return (
    <>
      <SampleActivity activity={sample.main} asPage />
      <Section ground="sage" hill={1} labelledBy="more-title">
        <h2 id="more-title" className="ve-h2">
          {sample.more.length ? <>More to <em>try at home</em></> : <>More activities <em>on the way</em></>}
        </h2>
        {sample.more.length ? (
          <ul className={styles.moreActivities}>
            {sample.more.map((a, i) => (
              <li key={i} className="ve-card">
                <div className={styles.badges}>
                  <span className="ve-badge">{a.theme}</span>
                  <span className="ve-badge ve-badge--honey">{a.minutes} min</span>
                  <span className="ve-badge ve-badge--clay">{a.ages}</span>
                </div>
                <h3 className="ve-h3">{a.title}</h3>
                <p><strong>Gather:</strong> {a.materials.join(", ")}</p>
                <ol>{a.steps.map((s, n) => <li key={n}>{s}</li>)}</ol>
                <p><strong>Ask afterwards:</strong> &ldquo;{a.ask}&rdquo;</p>
              </li>
            ))}
          </ul>
        ) : (
          <div style={{ marginTop: "1.5rem", maxWidth: "40rem" }}>
            <Placeholder>
              Further sample activities will come from the learning library once Bianca and Alex have written and approved them.
            </Placeholder>
          </div>
        )}
      </Section>
      <InquiryCta />
    </>
  );
}
