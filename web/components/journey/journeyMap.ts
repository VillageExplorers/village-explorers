/*
  Where the path goes. Pure geometry, no DOM: given the measured page, it
  returns the path as a list of legs, top to bottom, in page pixels.

  - sky:   from beside the headline, down through the clouds.
  - hill:  over the horizon and down the trail already drawn on the hero's
           hills (the same curves as HeroLandscape's TRAIL).
  - cross: from one side of the page to the other, through the clearing
           between two sections, so it never runs under the words.
  - walk:  down the page margin beside a section.
  - home:  the last few steps to the lantern.
*/
export type LegKind = "sky" | "hill" | "cross" | "walk" | "home";
export type Leg = { kind: LegKind; d: string; from: number; to: number; section?: string };
export type Pt = [number, number];

export type PageMap = {
  width: number;
  /** Hero: full height, the height of its sticky scene, and of the landscape in it. */
  hero: { height: number; stage: number; landscape: number };
  /** Every section after the hero: where its content (not its padding) sits. */
  sections: { id: string; top: number; bottom: number; left: number; right: number }[];
  lantern: Pt;
};

const n = (v: number) => +v.toFixed(1);
const cubic = (a: Pt, b: Pt, c: Pt) => `C${n(a[0])} ${n(a[1])} ${n(b[0])} ${n(b[1])} ${n(c[0])} ${n(c[1])}`;

/** A smooth curve through every point (Catmull-Rom as cubics). */
function through(pts: Pt[]): string {
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    d += cubic([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6], p2);
  }
  return d;
}

/* HeroLandscape's trail, walked downhill, in its own 1440 x 560 drawing. */
const HILL_TRAIL: Pt[] = [[1260, 304], [1238, 318], [1196, 372], [1150, 400], [1112, 408], [1048, 428], [948, 470], [880, 478], [770, 498], [698, 526], [640, 560]];

export function planJourney({ width: W, hero, sections, lantern }: PageMap): Leg[] {
  const legs: Leg[] = [];
  const small = W < 720;
  const H = hero.stage;

  /* ---------- over the hills ---------- */
  const s = Math.max(W / 1440, hero.landscape / 560);
  const onHill = ([x, y]: Pt): Pt => [W / 2 + (x - 720) * s, hero.height - (560 - y) * s];
  // Narrow screens crop the drawing: join the trail where it comes into view.
  const hill = HILL_TRAIL.map(onHill).filter(([x]) => x < W * 0.94);
  const crest = hill[0];

  /* ---------- through the clouds, with one loop on the breeze ---------- */
  const y0 = H * (small ? 0.88 : 0.4);
  const drop = crest[1] - y0;
  const at = (x: number, t: number): Pt => [x * W, y0 + drop * t];
  const r = Math.min(W * 0.085, H * 0.15);
  const loop: Pt = at(small ? 0.42 : 0.36, small ? 0.5 : 0.52);
  const ring = (deg: number): Pt => [loop[0] + r * Math.cos((deg * Math.PI) / 180), loop[1] + r * Math.sin((deg * Math.PI) / 180)];
  const sky: Pt[] = [
    at(small ? 0.8 : 0.74, 0),
    at(0.86, 0.13),
    at(0.7, 0.29),
    at(small ? 0.5 : 0.46, 0.36),
    ring(-160), ring(140), ring(70), ring(0), ring(-70), ring(-150), ring(150), ring(80),
    at(0.62, small ? 0.74 : 0.72),
    at(0.86, 0.84),
    crest,
  ];
  legs.push({ kind: "sky", d: through(sky), from: sky[0][1], to: crest[1] });
  const foot = hill[hill.length - 1];
  legs.push({ kind: "hill", d: through(hill), from: crest[1], to: foot[1] });

  /* ---------- down the page, side to side ---------- */
  let here = foot;
  sections.forEach((sec, i) => {
    const last = i === sections.length - 1;
    if (last) {
      const mid = lantern[1] - (lantern[1] - here[1]) * 0.45;
      legs.push({ kind: "home", d: `M${n(here[0])} ${n(here[1])}${cubic([here[0], mid], [lantern[0], here[1] + (mid - here[1]) * 0.6], lantern)}`, from: here[1], to: lantern[1], section: sec.id });
      return;
    }
    const right = i % 2 === 0;
    const margin = right ? W - sec.right : sec.left;
    const lane = Math.min(margin / 2, 96);
    const x = right ? W - margin + lane * (margin > 150 ? 0.9 : 1) : margin - lane * (margin > 150 ? 0.9 : 1);
    const wide = Math.min(margin * 0.22, 30);

    // Cross the clearing above the section.
    const start: Pt = [x, sec.top + (small ? 4 : 30)];
    const span = start[1] - here[1];
    legs.push({ kind: "cross", d: `M${n(here[0])} ${n(here[1])}${cubic([here[0], here[1] + span * 0.62], [x, start[1] - span * 0.62], start)}`, from: here[1], to: start[1], section: sec.id });

    // Then wander down beside it.
    const end: Pt = [x, sec.bottom + (small ? 2 : 12)];
    const bends = Math.max(1, Math.round((end[1] - start[1]) / 340));
    const step = (end[1] - start[1]) / bends;
    let d = `M${n(start[0])} ${n(start[1])}`;
    for (let b = 0; b < bends; b++) {
      const dir = (b % 2 ? 1 : -1) * wide;
      const y = start[1] + step * b;
      d += cubic([x + dir, y + step * 0.33], [x + dir, y + step * 0.67], [x, y + step]);
    }
    legs.push({ kind: "walk", d, from: start[1], to: end[1], section: sec.id });
    here = end;
  });
  return legs;
}
