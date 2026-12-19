"use client";

import { useState } from "react";
import { Section } from "@/components/ui/Section";
import { Leafy } from "@/components/ui/Leafy";
import { tableCards } from "@/content/explore";
import styles from "./explore.module.css";

type Filter = "all" | "topic" | "game";
const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "topic", label: "Talk" },
  { id: "game", label: "Quick games" },
];

/**
 * Around the Table: a short interlude. Shuffle and draw one of the family
 * portal's own sample cards and use it at dinner tonight.
 */
export function TableTaster() {
  const [order, setOrder] = useState(() => tableCards.map((_, n) => n));
  const [filter, setFilter] = useState<Filter>("all");
  const [pos, setPos] = useState(1);
  const [shuffling, setShuffling] = useState(false);
  const pool = order.filter((n) => filter === "all" || tableCards[n].kind === filter);
  const card = tableCards[pool[pos % pool.length]];

  const shuffle = () => {
    const next = [...order];
    for (let n = next.length - 1; n > 0; n--) {
      const j = Math.floor(Math.random() * (n + 1));
      [next[n], next[j]] = [next[j], next[n]];
    }
    setOrder(next);
    setPos(0);
    setShuffling(true);
    window.setTimeout(() => setShuffling(false), 500);
  };

  return (
    <Section id="table" ground="clay" hill={1} time="golden" clouds labelledBy="table-title" className={styles.tableSection}>
      <div className={styles.table}>
        <div className={styles.tableCopy}>
          <p className="ve-eyebrow">Around the table</p>
          <h2 id="table-title" className="ve-h2">
            Try one at <em>dinner tonight</em>
          </h2>
          <p className="ve-lede">One tap, one card. Read it aloud, then put the phone down. Members get a new card every week, plus quick games and printable decks.</p>
          <div className={styles.seg} role="group" aria-label="Card type">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => {
                  setFilter(f.id);
                  setPos(0);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.deckWrap}>
          <div className={styles.deck} data-shuffling={shuffling}>
            <span className={styles.under} aria-hidden="true" />
            <span className={styles.under2} aria-hidden="true" />
            <article key={`${card.title}-${pos}`} className={styles.tableCard} aria-live="polite" aria-labelledby="table-card-prompt" data-no-tilt>
              <span className={`ve-badge ${card.kind === "game" ? "ve-badge--honey" : ""}`}>
                {card.kind === "game" ? "Quick game" : "Talk"} · {card.theme}
              </span>
              <p id="table-card-prompt" className={styles.prompt}>
                {card.prompt}
              </p>
              {card.steps.length ? (
                <ol>
                  {card.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              ) : null}
              <p className={styles.toddler}>
                <strong>Little ones can join:</strong> {card.toddler}
              </p>
              <p className={styles.cardMeta}>
                {card.title} · card {(pos % pool.length) + 1} of {pool.length}
              </p>
            </article>
          </div>
          <div className={styles.deckActions}>
            <Leafy arrangement="c">
              <button type="button" className="ve-btn" onClick={() => setPos((p) => p + 1)}>
                Draw a card
              </button>
            </Leafy>
            <button type="button" className="ve-btn ve-btn--secondary ve-btn--small" onClick={shuffle}>
              Shuffle
            </button>
          </div>
          <p className={styles.sampleNote}>Sample cards from the family portal. Bianca and Alex will replace or approve them.</p>
        </div>
      </div>
    </Section>
  );
}
