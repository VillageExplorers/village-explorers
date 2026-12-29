/*
  Where the path goes. Pure geometry, no DOM: given the measured page, it
  returns the path as a list of legs, top to bottom, in page pixels.

  - sky:   from beside the headline, down through the clouds.
  - hill:  over the horizon and down the trail already drawn on the hero's
           hills (ROAD_LINE in valleyMap.ts).
  - cross: from one side of the page to the other, through the clearing
           between two sections, so it never runs under the words.
  - walk:  down the page margin beside a section.
  - home:  the last few steps to the lantern.
*/
import { cubic, through, type Pt } from "./curves";
import { ROAD_LINE, VALLEY } from "./valleyMap";

export type LegKind = "sky" | "hill" | "cross" | "walk" | "home";
export type Leg = { kind: LegKind; d: string; from: number; to: number; section?: string; /** A side road from the middle of a crossing to the section it leads to. */ spur?: Pt; /** How far along the crossing the side road turns off. */ fork?: number };

export type PageMap = {
  width: number;
  /** Hero: full height, the height of its sticky scene, and of the landscape in it. */
  hero: { height: number; stage: number; landscape: number; /** The road as the 3D valley's last frame shows it, in the scene's own pixels. */ road?: Pt[] };
  /** Every section after the hero: where its content (not its padding) sits. */
  sections: { id: string; top: number; bottom: number; left: number; right: number }[];
  lantern: Pt;
};

const n = (v: number) => +v.toFixed(1);

export function planJourney({ width: W, hero, sections, lantern }: PageMap): Leg[] {
  const legs: Leg[] = [];
  const small = W < 720;
  const H = hero.stage;

  /* ---------- over the hills ---------- */
  const s = Math.max(W / VALLEY.w, hero.landscape / VALLEY.h);
  const onHill = ([x, y]: Pt): Pt => [W / 2 + (x - 720) * s, hero.height - (VALLEY.h - y) * s];
  // Narrow screens crop the drawing: join the trail where it comes into view.
  const drawn = ROAD_LINE.map(onHill);
  const road = hero.road ? hero.road.map(([x, y]): Pt => [x, hero.height - H + y]) : drawn;
  const hill = road.filter(([x], i) => i === road.length - 1 || (x > 0 && x < W * 0.94));
  const crest = hill[0];

  /* ---------- through the clouds, with one loop on the breeze ---------- */
  const y0 = H * (small ? 0.88 : 0.4);
  const drop = crest[1] - y0;
  const at = (x: number, t: number): Pt => [x * W, y0 + drop * t];
  const r = Math.min(W * 0.085, H * 0.15);
  // The loop belongs to the fall. Over the walk the leaf only drifts on ahead, out of the way.
  const loop: Pt = at(small ? 0.42 : 0.36, 0.36);
  const ring = (deg: number): Pt => [loop[0] + r * Math.cos((deg * Math.PI) / 180), loop[1] + r * Math.sin((deg * Math.PI) / 180)];
  const sky: Pt[] = [
    at(small ? 0.8 : 0.74, 0),
    at(0.86, 0.1),
    at(0.7, 0.2),
    at(small ? 0.5 : 0.46, 0.25),
    ring(-160), ring(140), ring(70), ring(0), ring(-70), ring(-150), ring(150), ring(80),
    at(0.62, 0.52),
    at(0.84, 0.66),
    at(0.88, 0.84),
    crest,
  ];
  legs.push({ kind: "sky", d: through(sky), from: sky[0][1], to: crest[1] });
  const foot = hill[hill.length - 1];
  legs.push({ kind: "hill", d: through(hill), from: crest[1], to: foot[1] });

  /* ---------- down the page, side to side ---------- */
  let here = foot;
  // The 3D valley's road arrives at a slant, and the page's road keeps to it.
  const lean = hero.road ? (foot[0] - hill[hill.length - 2][0]) / Math.max(1, foot[1] - hill[hill.length - 2][1]) : 0;
  sections.forEach((sec, i) => {
    const last = i === sections.length - 1;
    if (last) {
      const mid = lantern[1] - (lantern[1] - here[1]) * 0.45;
      legs.push({ kind: "home", d: `M${n(here[0])} ${n(here[1])}${cubic([here[0], mid], [lantern[0], here[1] + (mid - here[1]) * 0.6], lantern)}`, from: here[1], to: lantern[1], section: sec.id });
      return;
    }
    const right = i % 2 === 0;
    const margin = right ? W - sec.right : sec.left;
    // With no margin to walk in, as on a phone, the road runs off the edge of
    // the page and comes back at the next clearing, clear of the words.
    const lane = margin < 60 ? margin + 28 : Math.min(margin / 2, 96);
    const x = right ? W - margin + lane * (margin > 150 ? 0.9 : 1) : margin - lane * (margin > 150 ? 0.9 : 1);
    const wide = Math.min(margin * 0.22, 30);

    // The side road ends a little way in from the edge, further when it turns off close to it.
    const side = i === 0 ? (small ? 52 : 70) : small ? 150 : right ? 170 : 70;

    // Cross the clearing above the section.
    const start: Pt = [x, sec.top + (small ? 4 : 30)];
    const span = start[1] - here[1];
    legs.push({ kind: "cross", d: `M${n(here[0])} ${n(here[1])}${cubic([here[0] + (i ? 0 : span * 0.62 * lean), here[1] + span * 0.62], [x, start[1] - span * 0.62], start)}`, from: here[1], to: start[1], section: sec.id, fork: small && i === 0 ? 0.3 : right ? 0.1 : 0.34, spur: [sec.left + side, sec.top - (small ? 22 : 34)] });

    // Then wander down beside it.
    const end: Pt = [x, sec.bottom + (small ? 2 : 12)];
    const bends = Math.max(1, Math.round((end[1] - start[1]) / 340));
    const step = (end[1] - start[1]) / bends;
    let d = `M${n(start[0])} ${n(start[1])}`;
    for (let b = 0; b < bends; b++) {
      const dir = (b % 2 ? 1 : -1) * wide;
      const y = start[1] + step * b;
      // Straight down at both ends, so it meets the crossings without a corner.
      d += cubic([b ? x + dir : x, y + step * 0.33], [b < bends - 1 ? x + dir : x, y + step * 0.67], [x, y + step]);
    }
    legs.push({ kind: "walk", d, from: start[1], to: end[1], section: sec.id });
    here = end;
  });
  return legs;
}
