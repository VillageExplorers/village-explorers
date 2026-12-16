"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Section, SectionHead } from "@/components/ui/Section";
import { Leafy } from "@/components/ui/Leafy";
import { join } from "@/content/site";
import { ages, explorerActivities, interests, times, ways, type Age, type Interest, type Minutes, type Way } from "@/content/explore";
import styles from "./explore.module.css";

/**
 * Build Your Explorer: the evolution of the homepage sample activity.
 * Four choices about a child build an activity a family could start this
 * afternoon. Choices and ticks live only in this component; nothing is
 * typed, stored or sent.
 */
export function BuildYourExplorer() {
  const [age, setAge] = useState<Age>("4-5");
  const [interest, setInterest] = useState<Interest>("nature");
  const [time, setTime] = useState<Minutes>(20);
  const [way, setWay] = useState<Way>("watcher");
  const a = explorerActivities[interest];
  const count = time === 10 ? 3 : time === 20 ? 4 : 5;
  const steps = a.steps.slice(0, count);
  const key = `${interest}-${count}`;
  const [gathered, setGathered] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<Record<string, boolean>>({});
  useEffect(() => {
    setGathered({});
    setDone({});
  }, [interest]);
  const doneCount = steps.filter((_, i) => done[`${key}-${i}`]).length;
  const finished = doneCount === steps.length;
  const wayInfo = ways.find((w) => w.id === way)!;
  const other = ways[(ways.indexOf(wayInfo) + 1) % ways.length];
  const who = useMemo(
    () => `An explorer ${ages.find((x) => x.id === age)!.phrase} who loves ${interests.find((x) => x.id === interest)!.label.toLowerCase()} and ${wayInfo.hint}.`,
    [age, interest, wayInfo],
  );

  return (
    <Section id="sample-activity" ground="sage" seam="treeline" labelledBy="explorer-title" className={styles.explorerSection}>
      <SectionHead
        eyebrow="Build your explorer"
        titleId="explorer-title"
        title={
          <>
            Meet your explorer, <em>then go explore</em>
          </>
        }
        lede="Every child learns differently. Tell us a little about yours and we'll build an activity you could start this afternoon, the way a weekly plan would."
      />
      <div className={styles.explorer}>
        <form className={styles.explorerPick} onSubmit={(e) => e.preventDefault()} aria-label="About your explorer">
          <fieldset>
            <legend>How old is your explorer?</legend>
            <div className={styles.chips}>
              {ages.map((x) => (
                <label key={x.id} className="ve-chip">
                  <input type="radio" name="age" value={x.id} checked={age === x.id} onChange={() => setAge(x.id)} />
                  <span>{x.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>What are they into right now?</legend>
            <div className={styles.chips}>
              {interests.map((x) => (
                <label key={x.id} className="ve-chip">
                  <input type="radio" name="interest" value={x.id} checked={interest === x.id} onChange={() => setInterest(x.id)} />
                  <span>{x.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>How much time do you have today?</legend>
            <div className={styles.chips}>
              {times.map((t) => (
                <label key={t} className="ve-chip">
                  <input type="radio" name="time" value={t} checked={time === t} onChange={() => setTime(t)} />
                  <span>{t} minutes</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>How do they like to learn?</legend>
            <div className={styles.waySigns}>
              {ways.map((w) => (
                <label key={w.id} className={styles.waySign}>
                  <input type="radio" name="way" value={w.id} checked={way === w.id} onChange={() => setWay(w.id)} />
                  <span>
                    {w.title} <small>· {w.hint}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </form>

        <article className={`ve-card ${styles.explorerResult}`} aria-labelledby="explorer-activity" aria-live="polite" data-no-tilt>
          <span className={styles.tapeStrip} aria-hidden="true" />
          <p className={styles.explorerWho}>{who}</p>
          <div className={styles.badges}>
            <span className="ve-badge">{a.theme}</span>
            <span className="ve-badge ve-badge--honey">{time} min</span>
            <span className="ve-badge ve-badge--clay">{ages.find((x) => x.id === age)!.label}</span>
          </div>
          <h3 id="explorer-activity" className="ve-h2">
            {a.title}
          </h3>
          <p className={styles.objective}>
            <span>What they&apos;re learning</span>
            {a.objective[age]}
          </p>
          <div className={styles.explorerCols}>
            <div>
              <h4 className={styles.miniHead}>Gather</h4>
              <ul className={styles.gather}>
                {a.materials.map((m) => (
                  <li key={m}>
                    <label>
                      <input type="checkbox" checked={!!gathered[m]} onChange={() => setGathered((g) => ({ ...g, [m]: !g[m] }))} />
                      <span>{m}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className={styles.miniHead}>
                Explore <span className={styles.progress}>{doneCount} of {steps.length} done</span>
              </h4>
              <ol className={styles.explorerSteps}>
                {steps.map((s, i) => {
                  const k = `${key}-${i}`;
                  return (
                    <li key={k} data-done={!!done[k]} data-extra={i >= 3}>
                      <label>
                        <input type="checkbox" checked={!!done[k]} onChange={() => setDone((d) => ({ ...d, [k]: !d[k] }))} />
                        <span className={styles.stepMark} aria-hidden="true">
                          {i + 1}
                        </span>
                        <span>{s}</span>
                      </label>
                    </li>
                  );
                })}
              </ol>
              {count < 5 ? (
                <p className={styles.more}>
                  More time? {5 - count} more step{5 - count > 1 ? "s" : ""} at {count === 3 ? "20 and 30" : "30"} minutes.
                </p>
              ) : null}
            </div>
          </div>
          <div className={styles.ways}>
            <p className={styles.wayMain}>
              <strong>Their way in: {wayInfo.title}</strong>
              {a.ways[way]}
            </p>
            <p className={styles.wayAlt}>
              <strong>Another way to join in</strong>
              {a.ways[other.id]}
            </p>
          </div>
          <p className={styles.askLine}>Ask afterwards: &ldquo;{a.ask}&rdquo;</p>
          {finished ? (
            <div className={styles.finished}>
              <p>
                <strong>Lovely work, explorers.</strong> For members, this is where you&apos;d tell us how it went, and next week&apos;s plan would build on it.
              </p>
              <Leafy arrangement="b" tones={["s", "f", "h"]}>
                <Link href={join.href} className="ve-btn ve-btn--small">
                  {join.label}
                </Link>
              </Leafy>
            </div>
          ) : (
            <p className={styles.quiet}>Not today? Watching counts. Leave the materials out and try again tomorrow.</p>
          )}
          <p className={styles.sampleNote}>Sample activity. Choices and ticks stay on this page; nothing is saved or sent.</p>
        </article>
      </div>
    </Section>
  );
}
