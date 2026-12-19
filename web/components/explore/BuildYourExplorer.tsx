"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Section, SectionHead } from "@/components/ui/Section";
import { Leafy } from "@/components/ui/Leafy";
import { AgePlant, ExplorerBadge, InterestIcon, PressedLeaf, TimeDial, WayIcon } from "@/components/storybook/Illustrations";
import { join } from "@/content/site";
import { ages, explorerActivities, interests, times, ways, type Age, type Interest, type Minutes, type Way } from "@/content/explore";
import styles from "./workshop.module.css";

/**
 * Build Your Explorer: the explorer's workshop.
 *
 * On the left, a workshop of wooden shelves. Each shelf holds illustrated
 * pieces (a plant for their age, a specimen for what they love, a sundial
 * for the time you have, a tool for how they learn); picking one builds the
 * explorer. On the right, the field journal writes up an activity for that
 * explorer: what to gather, a trail of steps to tick off, ways in, and a
 * question to ask afterwards.
 *
 * Every choice is a real radio button and every tick a real checkbox, so it
 * works with a keyboard and a screen reader exactly like a form. Nothing is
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
  const ageInfo = ages.find((x) => x.id === age)!;
  const interestInfo = interests.find((x) => x.id === interest)!;
  const wayInfo = ways.find((w) => w.id === way)!;
  const other = ways[(ways.indexOf(wayInfo) + 1) % ways.length];
  const who = useMemo(
    () => `An explorer ${ageInfo.phrase} who loves ${interestInfo.label.toLowerCase()} and ${wayInfo.hint}.`,
    [ageInfo, interestInfo, wayInfo],
  );
  const leafTone = interest === "art" || interest === "move" ? "clay" : interest === "build" || interest === "story" ? "honey" : "sage";

  return (
    <Section id="sample-activity" ground="sage" seam="treeline" time="morning" labelledBy="explorer-title" className={styles.section}>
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
      <div className={styles.workshop}>
        <form className={styles.bench} onSubmit={(e) => e.preventDefault()} aria-label="About your explorer">
          <Shelf legend="How old is your explorer?">
            {ages.map((x) => (
              <Piece key={x.id} name="age" value={x.id} checked={age === x.id} onPick={() => setAge(x.id)} art={<AgePlant age={x.id} />} label={x.label} />
            ))}
          </Shelf>
          <Shelf legend="What are they into right now?">
            {interests.map((x) => (
              <Piece
                key={x.id}
                name="interest"
                value={x.id}
                checked={interest === x.id}
                onPick={() => setInterest(x.id)}
                art={<InterestIcon interest={x.id} />}
                label={x.label}
              />
            ))}
          </Shelf>
          <Shelf legend="How much time do you have today?">
            {times.map((t) => (
              <Piece key={t} name="time" value={String(t)} checked={time === t} onPick={() => setTime(t)} art={<TimeDial minutes={t} />} label={`${t} minutes`} />
            ))}
          </Shelf>
          <Shelf legend="How do they like to learn?" perRow={2} wide>
            {ways.map((w) => (
              <Piece
                key={w.id}
                name="way"
                value={w.id}
                checked={way === w.id}
                onPick={() => setWay(w.id)}
                art={<WayIcon way={w.id} />}
                label={w.title}
                hint={w.hint}
              />
            ))}
          </Shelf>
        </form>

        <article className={styles.journal} aria-labelledby="explorer-activity" aria-live="polite" data-no-tilt>
          <div className={styles.binding} aria-hidden="true" />
          <div className={`sb-ruled ${styles.page}`}>
            <span className={`sb-tape ${styles.tape}`} aria-hidden="true" />
            <PressedLeaf tone={leafTone} className={styles.pressed} />
            {/* Keyed on the activity, so its contents settle in like a page turned. */}
            <div className={styles.entry} key={interest}>
              <header className={styles.entryHead}>
                <div>
                  <p className={styles.kicker}>Field journal · today&apos;s page</p>
                  <p className={styles.who}>{who}</p>
                </div>
                <ExplorerBadge age={age} interest={interest} className={styles.badge} />
              </header>
              <p className={styles.stamps}>
                <span className={`sb-stamp ${styles.stampSage}`}>{a.theme}</span>
                <span className={`sb-stamp ${styles.stampHoney}`}>{time} min</span>
                <span className={`sb-stamp ${styles.stampClay}`}>{ageInfo.label}</span>
              </p>
              <h3 id="explorer-activity" className={styles.title}>
                {a.title}
              </h3>
              <p className={styles.objective}>
                <span>What they&apos;re learning</span>
                <mark>{a.objective[age]}</mark>
              </p>

              <div className={styles.cols}>
                <section aria-labelledby="explorer-gather">
                  <h4 id="explorer-gather" className={styles.mini}>
                    Gather
                  </h4>
                  <ul className={styles.gather}>
                    {a.materials.map((m) => (
                      <li key={m}>
                        <label>
                          <input type="checkbox" checked={!!gathered[m]} onChange={() => setGathered((g) => ({ ...g, [m]: !g[m] }))} />
                          <Tick />
                          <span>{m}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </section>
                <section aria-labelledby="explorer-explore">
                  <h4 id="explorer-explore" className={styles.mini}>
                    Explore <span className={styles.progress}>{doneCount} of {steps.length} done</span>
                  </h4>
                  <ol className={styles.trail}>
                    {steps.map((s, i) => {
                      const k = `${key}-${i}`;
                      return (
                        <li key={k} data-done={!!done[k]} data-extra={i >= 3}>
                          <label>
                            <input type="checkbox" checked={!!done[k]} onChange={() => setDone((d) => ({ ...d, [k]: !d[k] }))} />
                            <span className={styles.stone} aria-hidden="true">
                              <span>{i + 1}</span>
                              <Footprint />
                            </span>
                            <span className={styles.stepText}>{s}</span>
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
                </section>
              </div>

              <div className={styles.notes}>
                <p className={`${styles.note} ${styles.noteSage}`}>
                  <span className="sb-tape sb-tape--sage" aria-hidden="true" />
                  <strong>Their way in: {wayInfo.title}</strong>
                  {a.ways[way]}
                </p>
                <p className={`${styles.note} ${styles.noteClay}`}>
                  <span className="sb-tape sb-tape--clay" aria-hidden="true" />
                  <strong>Another way to join in</strong>
                  {a.ways[other.id]}
                </p>
              </div>

              <p className={styles.ask}>
                <span>Ask afterwards</span>&ldquo;{a.ask}&rdquo;
              </p>

              {finished ? (
                <div className={styles.finished}>
                  <span className={styles.seal} aria-hidden="true">
                    <span>Explored!</span>
                  </span>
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
            </div>
            <p className={styles.sampleNote}>Sample activity. Choices and ticks stay on this page; nothing is saved or sent.</p>
          </div>
        </article>
      </div>
    </Section>
  );
}

/** One wooden shelf of the workshop: a group of choices standing on a plank. */
function Shelf({ legend, perRow = 3, wide, children }: { legend: string; perRow?: number; wide?: boolean; children: React.ReactNode[] }) {
  const rows: React.ReactNode[][] = [];
  children.forEach((c, i) => (i % perRow ? rows[rows.length - 1].push(c) : rows.push([c])));
  return (
    <fieldset className={styles.shelf} data-wide={wide || undefined} style={{ "--per-row": perRow } as React.CSSProperties}>
      <legend className={styles.shelfLabel}>{legend}</legend>
      {rows.map((row, i) => (
        <div key={i} className={styles.row}>
          <div className={styles.pieces}>{row}</div>
          <span className={`sb-wood ${styles.plank}`} aria-hidden="true" />
        </div>
      ))}
    </fieldset>
  );
}

/** A choice on the shelf: a real radio button dressed as an illustrated piece. */
function Piece({
  name,
  value,
  checked,
  onPick,
  art,
  label,
  hint,
}: {
  name: string;
  value: string;
  checked: boolean;
  onPick: () => void;
  art: React.ReactNode;
  label: string;
  hint?: string;
}) {
  return (
    <label className={styles.piece}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onPick} />
      <span className={styles.tile}>
        <span className={styles.art}>{art}</span>
        <span className={styles.pieceLabel}>
          {label}
          {hint ? <small>{hint}</small> : null}
        </span>
        <span className={styles.chosen} aria-hidden="true">
          <svg viewBox="0 0 16 16">
            <path d="M3.5 8.5 L6.8 11.5 L12.5 4.5" />
          </svg>
        </span>
      </span>
    </label>
  );
}

/** A hand-drawn box that gets a pencil tick. */
function Tick() {
  return (
    <span className={styles.box} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path className={styles.boxLine} d="M3.5 4.2 C9 3.6 15 3.8 20.6 3.4 C20.9 9 20.4 15 20.8 20.4 C15 20.9 9 20.6 3.3 20.8 C3.6 15 3.2 9 3.5 4.2Z" />
        <path className={styles.tickLine} d="M6.5 12.5 C8 14 9.2 15.6 10.4 17.4 C12.6 12.4 15.8 8.2 20.5 4.6" />
      </svg>
    </span>
  );
}

function Footprint() {
  return (
    <svg className={styles.foot} viewBox="0 0 20 24" aria-hidden="true">
      <ellipse cx="10" cy="15" rx="5" ry="7" />
      <circle cx="5.5" cy="5.5" r="1.8" />
      <circle cx="9" cy="3.6" r="2" />
      <circle cx="12.8" cy="4" r="1.8" />
      <circle cx="15.4" cy="6.4" r="1.5" />
    </svg>
  );
}
