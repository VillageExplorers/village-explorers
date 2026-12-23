"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { join, type AgeBand } from "@/content/site";
import type { SiteContent } from "@/lib/site/sections";
import { Section, SectionHead } from "@/components/ui/Section";
import { Trail } from "@/components/illustrations/Woodland";
import styles from "./home.module.css";
import { Leafy } from "@/components/ui/Leafy";
import { SAMPLE_BAND_EVENT } from "./HeroDiscovery";

const bandOrder: AgeBand[] = ["2-3", "4-5", "together"];

/**
 * Interactive sample: the same activity adapted three ways, the way the
 * learning engine will adapt one master lesson for each child. Progress
 * lives only in this component's state; nothing is stored or sent.
 */
export function SampleActivity({ activity: sampleActivity, asPage = false, ground = "parchment" }: {
  activity: SiteContent["sample_activities"]["main"]; asPage?: boolean; ground?: "parchment" | "sage";
}) {
  const noSteps = () => Object.fromEntries(bandOrder.map((b) => [b, sampleActivity.bands[b].steps.map(() => false)])) as Record<AgeBand, boolean[]>;
  const [band, setBand] = useState<AgeBand>("4-5");
  const [gathered, setGathered] = useState<boolean[]>(() => sampleActivity.materials.map(() => false));
  const [done, setDone] = useState(noSteps);
  const groupId = useId();
  // The hero's Today's Discovery card can open this sample on the version it showed.
  useEffect(() => {
    const onBand = (e: Event) => {
      const b = (e as CustomEvent<AgeBand>).detail;
      if (bandOrder.includes(b)) setBand(b);
    };
    window.addEventListener(SAMPLE_BAND_EVENT, onBand);
    return () => window.removeEventListener(SAMPLE_BAND_EVENT, onBand);
  }, []);
  const current = sampleActivity.bands[band];
  const doneSteps = done[band];
  const stepsDone = doneSteps.filter(Boolean).length;
  const allGathered = gathered.every(Boolean);
  const finished = stepsDone === current.steps.length;

  const toggleStep = (i: number) =>
    setDone((d) => ({ ...d, [band]: d[band].map((v, j) => (j === i ? !v : v)) }));

  const reset = () => {
    setGathered(sampleActivity.materials.map(() => false));
    setDone(noSteps());
  };

  return (
    <Section id="sample-activity" ground={ground} hill={asPage ? undefined : 3} labelledBy="sample-title">
      <SectionHead
        as={asPage ? "h1" : "h2"}
        eyebrow="Try a sample activity"
        titleId="sample-title"
        title={
          <>
            One activity, <em>made for your child</em>
          </>
        }
        lede="Every activity comes in versions for different ages and for siblings together. Pick one and try it this afternoon."
      />

      <article className={`ve-card ${styles.activity}`} aria-labelledby="activity-name">
        <header className={styles.activityHead}>
          <div className={styles.activityTitle}>
            <div className={styles.badges}>
              <span className="ve-badge">{sampleActivity.theme}</span>
              <span className="ve-badge ve-badge--honey">{sampleActivity.minutes} min</span>
            </div>
            <h3 id="activity-name" className="ve-h2">
              {sampleActivity.title}
            </h3>
          </div>
          <fieldset className={styles.bandPicker}>
            <legend className="ve-label">Show the version for</legend>
            <div className={styles.bandOptions}>
              {bandOrder.map((b) => (
                <label key={b} className="ve-chip">
                  <input
                    type="radio"
                    name={`band-${groupId}`}
                    value={b}
                    checked={band === b}
                    onChange={() => setBand(b)}
                  />
                  <span>{sampleActivity.bands[b].label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </header>

        <div className={styles.activityBody}>
          <section className={styles.materials} aria-labelledby="materials-title">
            <h4 id="materials-title" className={styles.panelTitle}>
              Gather
            </h4>
            <ul className={styles.checklist}>
              {sampleActivity.materials.map((m, i) => (
                <li key={m}>
                  <label>
                    <input
                      type="checkbox"
                      checked={gathered[i]}
                      onChange={() => setGathered((g) => g.map((v, j) => (j === i ? !v : v)))}
                    />
                    <span>{m}</span>
                  </label>
                </li>
              ))}
            </ul>
            <p className={styles.tip}>
              <strong>Caregiver tip: </strong>
              {current.tip}
            </p>
          </section>

          <section className={styles.explore} aria-labelledby="steps-title">
            <div className={styles.exploreHead}>
              <h4 id="steps-title" className={styles.panelTitle}>
                Explore · {current.label}
              </h4>
              <p className={styles.progress} aria-live="polite">
                {stepsDone} of {current.steps.length} done
              </p>
            </div>
            <div className={styles.trailWrap}>
            <svg className={styles.trailLine} viewBox="0 0 12 300" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <Trail d="M6 6V294" width={4} gap={11} />
            </svg>
            <ol className={styles.trailSteps}>
              {current.steps.map((s, i) => (
                <li key={`${band}-${i}`} data-done={doneSteps[i]}>
                  <label>
                    <input type="checkbox" checked={doneSteps[i]} onChange={() => toggleStep(i)} />
                    <span className={styles.stepMarker} aria-hidden="true">
                      {i + 1}
                    </span>
                    <span className={styles.stepText}>{s}</span>
                  </label>
                </li>
              ))}
            </ol>
            </div>
            <div className={styles.askBox}>
              <span className="ve-eyebrow">Ask afterwards</span>
              <p>&ldquo;{sampleActivity.ask}&rdquo;</p>
            </div>
            <div aria-live="polite">
              {finished ? (
                <div className={styles.finished}>
                  <p>
                    <strong>Lovely work, explorers.</strong>{" "}
                    {allGathered ? "" : "(Even without every material ticked off.) "}
                    For members, this is where you&apos;d tell us how it went, and next week&apos;s plan would build on it.
                  </p>
                  <div className="ve-actions">
                    <Leafy arrangement="b" tones={["s", "f", "h"]}>
                      <Link href={join.href} className="ve-btn ve-btn--small">
                        {join.label}
                      </Link>
                    </Leafy>
                    <button type="button" className="ve-btn ve-btn--small ve-btn--secondary" onClick={reset}>
                      Start again
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        </div>
        <p className={styles.activityNote}>
          Sample only. Ticks stay on this page and disappear when you leave; nothing is saved or sent.
        </p>
      </article>
    </Section>
  );
}
