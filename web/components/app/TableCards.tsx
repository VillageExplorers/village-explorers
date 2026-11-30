"use client";

import { useMemo, useState } from "react";

export type TableCard = {
  id: string; card: "topic" | "game"; title: string; prompt: string; toddler: string | null; steps: string[]; sample: boolean; theme: string | null;
};

/*
  Around the Table: one tap picks a conversation prompt or a quick game;
  Shuffle brings up another. Big type, short text, made to read aloud with
  the phone put down. No network calls: every card is already on the page.
*/
export function TableCards({ cards, initial }: { cards: TableCard[]; initial: string | null }) {
  const topics = useMemo(() => cards.filter((c) => c.card === "topic"), [cards]);
  const games = useMemo(() => cards.filter((c) => c.card === "game"), [cards]);
  const [current, setCurrent] = useState<TableCard | null>(() => cards.find((c) => c.id === initial) ?? null);

  const pick = (pool: TableCard[]) => {
    if (!pool.length) return;
    const others = pool.length > 1 ? pool.filter((c) => c.id !== current?.id) : pool;
    setCurrent(others[Math.floor(Math.random() * others.length)]);
  };

  return (
    <div className="ve-stack">
      <div className="ve-table-buttons">
        <button type="button" className="ve-btn ve-btn--honey" onClick={() => pick(topics)} disabled={!topics.length} data-testid="pick-topic">Pick a Topic</button>
        <button type="button" className="ve-btn" onClick={() => pick(games)} disabled={!games.length} data-testid="pick-game">Play a Quick Game</button>
      </div>
      <div aria-live="polite">
        {current ? (
          <article className={`ve-table-card ve-table-card--${current.card}`} data-testid="table-card" data-card={current.id}>
            <p className="ve-eyebrow">{current.card === "game" ? "Quick game" : "Conversation"}{current.theme ? ` · ${current.theme}` : ""}
              {current.sample && <span className="ve-tag ve-tag--draft" style={{ marginLeft: 8 }}>Sample</span>}</p>
            <h2>{current.prompt}</h2>
            {current.steps.length > 0 && <ol className="ve-steps-list">{current.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
            {current.toddler && <p className="toddler"><strong>Little ones can join: </strong>{current.toddler}</p>}
            <button type="button" className="ve-btn ve-btn--secondary ve-btn--small" onClick={() => pick(current.card === "game" ? games : topics)} data-testid="shuffle">Shuffle</button>
          </article>
        ) : (
          <p className="ve-empty">Tap a button to bring up a card.</p>
        )}
      </div>
    </div>
  );
}
