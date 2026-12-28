import { CloudFilter, type Light } from "@/components/explore/CloudSky";

/*
  One day on the trail.

  The hero is a sunrise. Scrolling down the homepage walks through the rest
  of that day: late morning, high noon, the golden hour around the dinner
  table, a rosy dusk with the founders, and night at the end of the trail,
  where the lantern is lit. The section grounds stay the approved palette;
  what changes is the light:

  - Cloud seams: a few of the hero's own cumulus banks rest on the edges
    between sections, drawn with the hero's shapes and lighting filter, but
    relit for that hour (white at noon, honey at golden hour, rose at dusk,
    silver under the moon).
  - Shadows: the storybook shadows (styles/storybook.css) follow the sun
    across the sky, falling left in the morning, short at noon and long to
    the right by evening. Set per section with data-time.
  - The trail sun: on wide screens a small sun rides down the woodland trail
    as you read and turns into the moon near the end (WoodlandTrail.tsx).
  - Night: the last section gets stars, a crescent moon and a few fireflies
    around the lantern.

  Everything here is static SVG and CSS. The only motion is a slow cloud
  drift and the fireflies, both paused off screen and off with reduced
  motion. No extra scroll listeners: the trail sun reuses the trail's own.

  The cloud shapes (#ve-cb-1 … #ve-cb-4, #ve-cb-veil) are defined once by
  CloudPaint in the hero; this file only adds the lights for each hour.
*/

export type DayTime = "morning" | "noon" | "golden" | "dusk" | "night";

const BASE = { blur: 3.2, height: 8 } as const;
const LIGHTS: Record<Exclude<DayTime, "morning">, Light> & { morning: Light } = {
  // The hero's own sunlit tones, kept as they are.
  morning: { ...BASE, id: "ve-day-morning", shade: [0.78, 0.85, 0.92], mid: [0.98, 0.93, 0.86], light: [1, 0.98, 0.92], spec: 0.32, shadow: 0.08, sun: { azimuth: -22, elevation: 48 } },
  noon: { ...BASE, id: "ve-day-noon", shade: [0.8, 0.86, 0.92], mid: [0.97, 0.97, 0.96], light: [1, 1, 0.99], spec: 0.24, shadow: 0.07, sun: { azimuth: -80, elevation: 72 } },
  golden: { ...BASE, id: "ve-day-golden", shade: [0.84, 0.72, 0.64], mid: [1, 0.9, 0.76], light: [1, 0.97, 0.88], spec: 0.4, shadow: 0.1, sun: { azimuth: 190, elevation: 26 }, shadowColor: "#9a6a4a" },
  dusk: { ...BASE, id: "ve-day-dusk", shade: [0.8, 0.74, 0.84], mid: [0.99, 0.86, 0.82], light: [1, 0.95, 0.9], spec: 0.3, shadow: 0.12, sun: { azimuth: 184, elevation: 12 }, shadowColor: "#7a5670" },
  night: { ...BASE, id: "ve-day-night", shade: [0.2, 0.3, 0.27], mid: [0.47, 0.56, 0.54], light: [0.85, 0.89, 0.84], spec: 0.36, shadow: 0.22, sun: { azimuth: 215, elevation: 40 }, shadowColor: "#0f1d15" },
};

/** Fixed daylight for clouds away from the hero's rising sun (components/journey/CloudDeck.tsx). */
const DECK: Light = { ...BASE, id: "ve-day-deck", shade: [0.75, 0.83, 0.9], mid: [0.95, 0.935, 0.915], light: [1, 0.985, 0.95], spec: 0.2, shadow: 0.12, sun: { azimuth: -40, elevation: 34 } };
export const DECK_LIGHT = DECK.id;

/** The lights for every hour of the day, defined once on the page. */
export function DayPaint() {
  return (
    <svg style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }} aria-hidden="true" focusable="false">
      <defs>{[...Object.values(LIGHTS), DECK].map(CloudFilter)}</defs>
    </svg>
  );
}

/* Bank widths match CloudSky's BANKS (units of a 100-unit-tall cloud). */
const BANK_W: Record<string, number> = { "ve-cb-1": 270, "ve-cb-2": 240, "ve-cb-3": 260, "ve-cb-4": 250, "ve-cb-veil": 330 };
type Placement = { id: keyof typeof BANK_W | string; left: number; size: number; y: number; back?: boolean };

/* Hand-placed so seams never repeat and leave the middle of the page open. */
const SEAMS: Record<DayTime, Placement[]> = {
  morning: [
    { id: "ve-cb-2", left: -4, size: 22, y: -8 },
    { id: "ve-cb-3", left: 12, size: 13, y: -40, back: true },
    { id: "ve-cb-1", left: 78, size: 25, y: -18 },
  ],
  noon: [
    { id: "ve-cb-4", left: 2, size: 17, y: -30 },
    { id: "ve-cb-veil", left: 70, size: 32, y: -12 },
  ],
  golden: [
    { id: "ve-cb-1", left: -3, size: 26, y: -14 },
    { id: "ve-cb-4", left: 18, size: 12, y: -48, back: true },
    { id: "ve-cb-2", left: 74, size: 20, y: -26 },
    { id: "ve-cb-3", left: 88, size: 19, y: -2 },
  ],
  dusk: [
    { id: "ve-cb-veil", left: -6, size: 35, y: -16 },
    { id: "ve-cb-2", left: 80, size: 19, y: -30, back: true },
  ],
  night: [
    { id: "ve-cb-3", left: -2, size: 20, y: -22 },
    { id: "ve-cb-1", left: 72, size: 26, y: -10 },
    { id: "ve-cb-4", left: 64, size: 12, y: -46, back: true },
  ],
};

const PAD = 34;

/**
 * A few of the hero's clouds resting on a section's top edge, lit for the
 * hour the section stands for. Decorative only.
 */
export function CloudSeam({ time }: { time: DayTime }) {
  const light = LIGHTS[time].id;
  return (
    <div className="sb-cloudseam" data-time={time} aria-hidden="true">
      {SEAMS[time].map((c, i) => {
        const w = BANK_W[c.id] ?? 260;
        const vw = w + PAD * 2;
        const vh = 100 + PAD * 2;
        return (
          <div
            key={i}
            className={`sb-cloudseam__cloud${c.back ? " sb-cloudseam__cloud--back" : ""}`}
            style={{ left: `${c.left}%`, width: `${c.size}%`, aspectRatio: `${vw} / ${vh}`, translate: `0 ${-52 + c.y}%`, animationDelay: `${-i * 7}s` }}
          >
            <svg viewBox={`${-PAD} ${-PAD} ${vw} ${vh}`} focusable="false">
              <g filter={`url(#${light})`}>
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

/* Stars placed by a fixed seed, so server and browser draw the same sky. */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
const STARS = (() => {
  const r = rng(29);
  return Array.from({ length: 46 }, () => {
    const x = r() * 100;
    // Keep the middle column (headline and buttons) quieter.
    const y = r() * (x > 30 && x < 70 ? 30 : 70);
    return { x: +x.toFixed(2), y: +y.toFixed(2), s: +(0.6 + r() * 1.3).toFixed(2), d: +(r() * 6).toFixed(2) };
  });
})();
const FIREFLIES = [
  { x: 18, y: 62 },
  { x: 26, y: 78 },
  { x: 74, y: 58 },
  { x: 82, y: 74 },
  { x: 66, y: 84 },
  { x: 12, y: 86 },
  { x: 90, y: 64 },
];

/** Night at the end of the trail: stars, a crescent moon and fireflies. */
export function NightSky() {
  return (
    <div className="sb-night" aria-hidden="true">
      <svg className="sb-night__stars" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
        {STARS.map((st, i) => (
          <circle key={i} cx={st.x} cy={st.y} r={st.s * 0.12} style={{ animationDelay: `${-st.d}s` }} />
        ))}
      </svg>
      <svg className="sb-night__moon" viewBox="0 0 80 80" focusable="false">
        <defs>
          <radialGradient id="sb-moon-glow">
            <stop offset="0.3" stopColor="#f7f3e8" stopOpacity="0.35" />
            <stop offset="1" stopColor="#f7f3e8" stopOpacity="0" />
          </radialGradient>
          <mask id="sb-moon-cut">
            <rect width="80" height="80" fill="#fff" />
            <circle cx="49" cy="33" r="17" fill="#000" />
          </mask>
        </defs>
        <circle cx="40" cy="40" r="38" fill="url(#sb-moon-glow)" />
        <circle cx="40" cy="40" r="19" fill="#f7f3e8" mask="url(#sb-moon-cut)" />
      </svg>
      {FIREFLIES.map((f, i) => (
        <span key={i} className="sb-firefly" style={{ left: `${f.x}%`, top: `${f.y}%`, animationDelay: `${-i * 1.3}s` }} />
      ))}
    </div>
  );
}
