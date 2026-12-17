"use client";

import { useState } from "react";
import { Section } from "@/components/ui/Section";
import { steps as howSteps } from "@/content/site";
import { adaptations, checkInNotes, cycleSteps } from "@/content/explore";
import { PARTICIPATION } from "@/lib/lesson";
import styles from "./explore.module.css";

const R = 122;
const C = 2 * Math.PI * R;

/**
 * Growing Together: the same three steps as "How it works" (Tell us → We
 * plan → Explore & share), walked through Juniper's week. At the last step
 * the visitor picks how the activity went (the portal's real check-in
 * answers) and sees next week change right away.
 */
export function GrowingTogether() {
  const total = cycleSteps.length;
  const last = total - 1;
  const [step, setStep] = useState(last);
  const [part, setPart] = useState("joined_some");
  const [note, setNote] = useState("");
  const s = cycleSteps[step];
  const next = adaptations[part];
  const extra = checkInNotes.find((n) => n.id === note)?.extra ?? "";

  return (
    <Section id="how-it-works" ground="parchment" seam="stones" labelledBy="growing-title">
      <div className={styles.growing}>
        <header className={styles.growingHead}>
          <p className="ve-eyebrow">Growing together · how it works</p>
          <h2 id="growing-title" className="ve-h2">
            Your feedback <em>writes next week</em>
          </h2>
          <p className="ve-lede">Plans aren&apos;t fixed. What your child actually did this week shapes what comes next. Walk the three steps and try a check-in.</p>
          <ol className={styles.howShort}>
            {howSteps.map((h, n) => (
              <li key={h.title}>
                <span aria-hidden="true">{n + 1}</span>
                <span>
                  <strong>{h.title}.</strong> {h.body}
                </span>
              </li>
            ))}
          </ol>
        </header>

        <div className={styles.cycle} data-no-tilt>
          <div className={styles.ring}>
            <svg viewBox="0 0 340 340" aria-hidden="true" focusable="false">
              <circle cx="170" cy="170" r={R} fill="none" stroke="var(--ve-sage-tint)" strokeWidth="16" />
              <circle
                cx="170"
                cy="170"
                r={R}
                fill="none"
                stroke="var(--ve-honey)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${((C * (step + 1)) / total).toFixed(1)} ${C.toFixed(1)}`}
                transform="rotate(-90 170 170)"
                className={styles.ringWalk}
              />
            </svg>
            <ol className={styles.ringNodes} aria-label="The learning cycle">
              {cycleSteps.map((c, n) => {
                const ang = -Math.PI / 2 + (n * 2 * Math.PI) / total;
                return (
                  <li key={c.name} style={{ left: `${50 + 36 * Math.cos(ang)}%`, top: `${50 + 36 * Math.sin(ang)}%` }}>
                    <button type="button" aria-current={n === step ? "step" : undefined} onClick={() => setStep(n)}>
                      {c.name}
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className={styles.ringCenter} aria-hidden="true">
              Step {step + 1} of {total}
            </p>
          </div>

          <div className={styles.cyclePanel} aria-live="polite">
            <p className="ve-eyebrow">
              Step {step + 1} · {s.name}
            </p>
            <h3 className="ve-h2">{s.name}</h3>
            <p className="ve-muted">{s.body}</p>
            {step === last ? (
              <>
                <fieldset className={styles.opts}>
                  <legend>How did Cloud in a Jar go?</legend>
                  {Object.entries(PARTICIPATION).map(([id, label]) => (
                    <label key={id} className={styles.opt}>
                      <input type="radio" name="cycle-part" value={id} checked={part === id} onChange={() => setPart(id)} />
                      <span>{label}</span>
                    </label>
                  ))}
                </fieldset>
                <fieldset className={styles.chipRow}>
                  <legend>Add a note (optional)</legend>
                  {checkInNotes.map((n) => (
                    <label key={n.id || "none"} className="ve-chip">
                      <input type="radio" name="cycle-note" value={n.id} checked={note === n.id} onChange={() => setNote(n.id)} />
                      <span>{n.label}</span>
                    </label>
                  ))}
                </fieldset>
              </>
            ) : null}
            {step === last ? (
              <>
                <div className={styles.compare}>
                  <div className={styles.mini}>
                    <span>This week</span>
                    <strong>Cloud in a Jar</strong>
                    <span>20 min · &ldquo;{PARTICIPATION[part]}&rdquo;</span>
                  </div>
                  <span className={styles.arrow} aria-hidden="true">
                    →
                  </span>
                  <div className={`${styles.mini} ${styles.miniNext}`}>
                    <span>Next week</span>
                    <strong>{next.title}</strong>
                    <span>
                      {next.body}
                      {extra}
                    </span>
                  </div>
                </div>
                <p className={styles.quiet}>
                  <strong>Why:</strong> {next.why}
                </p>
              </>
            ) : null}
            <div className="ve-actions">
              <button type="button" className="ve-btn ve-btn--secondary ve-btn--small" onClick={() => setStep((n) => Math.max(0, n - 1))} disabled={step === 0}>
                Back
              </button>
              <button type="button" className="ve-btn ve-btn--small" onClick={() => setStep((n) => (n + 1) % total)}>
                {step === last ? "Start again" : "Next step"}
              </button>
            </div>
          </div>
        </div>
        <p className={styles.sampleNote}>Sample adaptations, written to show the idea. The check-in answers are the family portal&apos;s own.</p>
      </div>
    </Section>
  );
}
