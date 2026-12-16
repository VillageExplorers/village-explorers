"use client";

import { useState } from "react";
import { sampleActivity, type AgeBand } from "@/content/site";
import { scrollToSection } from "@/lib/sectionScroll";
import styles from "./home.module.css";

const bands: { id: AgeBand; label: string }[] = [
  { id: "2-3", label: "2–3" },
  { id: "4-5", label: "4–5" },
  { id: "together", label: "Siblings" },
];

/** Event the hero card sends so the full sample below opens on the same version. */
export const SAMPLE_BAND_EVENT = "ve:sample-band";

/**
 * Today's Discovery: a taste of the sample activity right in the hero.
 * Pick an age, step through the activity, then carry on with the full
 * version below. State lives here only; nothing is stored or sent.
 */
export function HeroDiscovery() {
  const [band, setBand] = useState<AgeBand>("4-5");
  const [step, setStep] = useState(0);
  const current = sampleActivity.bands[band];
  const total = current.steps.length;

  const choose = (b: AgeBand) => {
    setBand(b);
    setStep(0);
  };

  const tryIt = () => {
    window.dispatchEvent(new CustomEvent(SAMPLE_BAND_EVENT, { detail: band }));
    scrollToSection("sample-activity");
  };

  return (
    <article className={`ve-card ${styles.discovery}`} aria-labelledby="discovery-title" data-hero-card>
      <span className={styles.tape} aria-hidden="true" />
      <div className={styles.discoveryTop}>
        <span className="ve-eyebrow">Today&apos;s Discovery</span>
        <span className="ve-badge">
          {sampleActivity.theme} · {sampleActivity.minutes} min
        </span>
      </div>
      <h2 id="discovery-title" className="ve-h3">
        {sampleActivity.title}
      </h2>
      <div className={styles.discoveryBands} role="group" aria-label="Show the version for ages">
        {bands.map((b) => (
          <button key={b.id} type="button" aria-pressed={band === b.id} onClick={() => choose(b.id)}>
            {b.label}
          </button>
        ))}
      </div>
      <div className={styles.discoveryStep} aria-live="polite">
        <span className={styles.discoveryCount}>
          Step {step + 1} of {total}
        </span>
        <p>{current.steps[step]}</p>
      </div>
      <div className={styles.discoveryNav}>
        <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} aria-label="Previous step">
          ‹
        </button>
        <span className={styles.discoveryDots} aria-hidden="true">
          {current.steps.map((_, i) => (
            <i key={i} data-on={i <= step} />
          ))}
        </span>
        <button type="button" onClick={() => setStep((s) => Math.min(total - 1, s + 1))} disabled={step === total - 1} aria-label="Next step">
          ›
        </button>
      </div>
      <p className={styles.ask}>Ask: &ldquo;{sampleActivity.ask}&rdquo;</p>
      <button type="button" className={`ve-textlink ve-textlink--solo ${styles.discoveryGo}`} onClick={tryIt}>
        Try the whole activity
      </button>
    </article>
  );
}
