"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Section, SectionHead } from "@/components/ui/Section";
import { sampleWeek, weekMoods } from "@/content/explore";
import styles from "./explore.module.css";

const tabs = [...sampleWeek.days.map((d) => ({ id: d.short, label: d.short, sub: `${d.minutes} min` })), { id: "wknd", label: "Wknd", sub: "check-in" }];

/**
 * A Week in the Village: one sample week as an explorer's journal. Each day
 * shows who does it, what you need, what it teaches and the question to ask.
 * The weekend tab closes the loop with the check-in.
 */
export function WeekJournal() {
  const [i, setI] = useState(2);
  const [mood, setMood] = useState<string | null>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const go = (n: number) => {
    setI(n);
    refs.current[n]?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    const last = tabs.length - 1;
    const n = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i + last) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (n === null) return;
    e.preventDefault();
    go(n);
  };
  const d = sampleWeek.days[i];

  return (
    <Section id="week" ground="sage" seam="torn" time="noon" labelledBy="week-title">
      <div className={styles.weekLayout}>
        <SectionHead
          eyebrow="A week in the village"
          titleId="week-title"
          title={
            <>
              Open the explorer&apos;s <em>journal</em>
            </>
          }
          lede="Here's one sample week with a four-year-old: short activities, everyday materials and the whole family on the same plan. Open any day."
        />
        <dl className={styles.weekStats}>
          <div>
            <dt>This week&apos;s theme</dt>
            <dd>{sampleWeek.theme}</dd>
          </div>
          {sampleWeek.summary.map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.journal} data-no-tilt>
        <div className={styles.journalTabs} role="tablist" aria-label="Days of the sample week" onKeyDown={onKey}>
          {tabs.map((t, n) => (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[n] = el;
              }}
              type="button"
              role="tab"
              id={`week-tab-${t.id}`}
              aria-controls="week-page"
              aria-selected={n === i}
              tabIndex={n === i ? 0 : -1}
              onClick={() => setI(n)}
            >
              {t.label}
              <small>{t.sub}</small>
            </button>
          ))}
        </div>
        <div className={styles.spread} role="tabpanel" id="week-page" aria-labelledby={`week-tab-${tabs[i].id}`} tabIndex={0}>
          {d ? (
            <>
              <div className={styles.page}>
                <p className="ve-eyebrow">
                  {d.day} · {d.minutes} minutes
                </p>
                <h3 className="ve-h2">{d.title}</h3>
                <p className={styles.whoChip}>With: {d.who}</p>
                <p className={styles.objective}>
                  <span>Learning goal</span>
                  {d.goal}
                </p>
              </div>
              <div className={styles.page}>
                <div className={styles.taped}>
                  <h4 className={styles.miniHead}>You&apos;ll need</h4>
                  <ul>
                    {d.materials.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
                <p className={styles.askLine}>Ask: &ldquo;{d.ask}&rdquo;</p>
                <p className={styles.quiet}>{d.note}</p>
              </div>
            </>
          ) : (
            <>
              <div className={styles.page}>
                <p className="ve-eyebrow">Weekend · share back</p>
                <h3 className="ve-h2">How did the week go?</h3>
                <p className="ve-muted">One tap from anyone on the plan. It takes less than a minute and goes to Bianca and Alex.</p>
                <fieldset className={styles.moods}>
                  <legend className="ve-sr-only">How was the week?</legend>
                  {weekMoods.map((m) => (
                    <label key={m.id} className="ve-chip">
                      <input type="radio" name="week-mood" value={m.id} checked={mood === m.id} onChange={() => setMood(m.id)} />
                      <span>{m.label}</span>
                    </label>
                  ))}
                </fieldset>
              </div>
              <div className={styles.page}>
                <div className={styles.taped} aria-live="polite">
                  <h4 className={styles.miniHead}>Next week&apos;s plan</h4>
                  <p>{mood ? weekMoods.find((m) => m.id === mood)!.next : "Pick one to see what happens next."}</p>
                </div>
                <p className={styles.quiet}>
                  See <a className="ve-textlink" href="#how-it-works">Growing Together</a> for how a check-in changes the next activity.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
      <p className={styles.sampleNote}>Sample week. The theme and caregivers are made up.</p>
    </Section>
  );
}
