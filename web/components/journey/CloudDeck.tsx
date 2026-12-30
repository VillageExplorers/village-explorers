import { DECK_LIGHT } from "@/components/storybook/DaySky";
import styles from "./journey.module.css";

/*
  The clouds you fall through between the headline and the hills: the hero's
  own cumulus banks, much closer to the eye. `front` ones pass in front of
  the leaf, the others behind it. Placed in fractions of the descent; as you
  scroll they part to the sides (JourneyMotion.ts, data-part).
*/
type DeckCloud = { id: string; w: number; left: number; top: number; size: number; part: number; front?: boolean };
const PAD = 34;
const DECK: DeckCloud[] = [
  { id: "ve-cb-4", w: 250, left: 30, top: 0, size: 44, part: -10 },
  { id: "ve-cb-1", w: 270, left: -20, top: 3, size: 62, part: -22 },
  { id: "ve-cb-3", w: 260, left: 58, top: 5, size: 60, part: 22 },
  { id: "ve-cb-2", w: 240, left: 24, top: 19, size: 58, part: 14, front: true },
  { id: "ve-cb-3", w: 260, left: -26, top: 27, size: 70, part: -30, front: true },
  { id: "ve-cb-1", w: 270, left: 62, top: 31, size: 66, part: 30, front: true },
  { id: "ve-cb-veil", w: 330, left: 4, top: 45, size: 46, part: -34 },
  { id: "ve-cb-4", w: 250, left: 72, top: 52, size: 40, part: 34, front: true },
];

export function CloudDeck({ front = false }: { front?: boolean }) {
  return (
    <div className={`${styles.deck} ${front ? styles.deckFront : ""}`} data-journey-deck aria-hidden="true">
      {front ? null : <div className={styles.mist} />}
      {DECK.filter((c) => Boolean(c.front) === front).map((c, i) => {
        const vw = c.w + PAD * 2, vh = 100 + PAD * 2;
        return (
          <div key={i} className={styles.deckCloud} style={{ left: `${c.left}%`, top: `${c.top}%`, width: `${c.size}%`, aspectRatio: `${vw} / ${vh}` }} data-part={c.part}>
            <svg viewBox={`${-PAD} ${-PAD} ${vw} ${vh}`} focusable="false">
              <g filter={`url(#${DECK_LIGHT})`}>
                <rect x={-PAD} y={-PAD} width={vw} height={vh} fill="none" />
                <use href={`#${c.id}`} />
              </g>
            </svg>
          </div>
        );
      })}
    </div>
  );
}
