/*
  Builds the cloud lettering for the homepage hero.

  Each letter keeps its exact Fraunces outline, at the same settings as the
  site's headline (roman line: weight 600; italic line: weight 400; SOFT 50,
  WONK 1). On top of that outline the script adds what makes it a cloud:

  overlapping cumulus puffs, the same kind the sky clouds are made of:
  - core billows along the spine of each stroke, as wide as the stroke
  - edge billows sitting on the outline, varied in size, swelling past it so
    the edge billows organically
  Counters (the holes in a, e, g...) are kept open, so the letter stays
  readable. The page lights the puffs with the same filter as the sky.

  Output: components/explore/cloudLetters.data.ts (committed). Run again only
  if the wording changes:

    npm i --no-save --prefix /tmp/cloudtools fontkit @fontsource-variable/fraunces
    FONTKIT_DIR=/tmp/cloudtools/node_modules node scripts/cloud-letters/build.mjs
*/
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import path from "node:path";

const dir = process.env.FONTKIT_DIR;
if (!dir) throw new Error("Set FONTKIT_DIR to a node_modules folder holding fontkit and @fontsource-variable/fraunces");
const require = createRequire(path.join(dir, "x.js"));
const fontkit = require("fontkit");
const files = path.join(dir, "@fontsource-variable/fraunces/files");

const WORDS = [
  { text: "Playful", italic: false, line: 1 },
  { text: "learning", italic: false, line: 1 },
  { text: "that", italic: true, line: 2 },
  { text: "fits", italic: true, line: 2 },
  { text: "your", italic: true, line: 2 },
  { text: "family\u2019s", italic: true, line: 2 },
  { text: "week.", italic: true, line: 3 },
];

const EM = 100; // output units per em
const PX = 3; // raster pixels per output unit
// Same settings as the site's h1 (app/globals.css) and its italic em.
const ROMAN = { wght: 600, SOFT: 50, WONK: 1, opsz: 80 };
const ITALIC = { wght: 400, SOFT: 50, WONK: 1, opsz: 80 };
const TRACK = 0.075 * EM; // room for the cloud edge so letters never touch
export const INFLATE = 1.6; // soft outset of the outline, in units
// The cumulus edge is drawn in the page as a dotted round-capped stroke on the
// outline (even puffs, no data needed); this is how far it reaches.
const EDGE_MIN = 5, EDGE_MAX = 12.5; // edge billow radius range, in units
const EDGE = EDGE_MAX * 0.55;
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

function flatten(cmds, scale, ox) {
  const polys = [];
  let cur = null, x = 0, y = 0;
  const P = (px, py) => [ox + px * scale, -py * scale];
  for (const { command, args } of cmds) {
    if (command === "moveTo") { cur = [P(args[0], args[1])]; polys.push(cur); [x, y] = args; }
    else if (command === "lineTo") { cur.push(P(args[0], args[1])); [x, y] = args; }
    else if (command === "quadraticCurveTo") {
      const [cx, cy, ex, ey] = args;
      for (let t = 1; t <= 10; t++) { const u = t / 10, a = (1 - u) ** 2, b = 2 * u * (1 - u), c = u * u; cur.push(P(a * x + b * cx + c * ex, a * y + b * cy + c * ey)); }
      [x, y] = [ex, ey];
    } else if (command === "bezierCurveTo") {
      const [c1x, c1y, c2x, c2y, ex, ey] = args;
      for (let t = 1; t <= 12; t++) { const u = t / 12, v = 1 - u; cur.push(P(v ** 3 * x + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u ** 3 * ex, v ** 3 * y + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u ** 3 * ey)); }
      [x, y] = [ex, ey];
    }
  }
  return polys.filter((p) => p.length > 2);
}

function rasterize(polys, x0, y0, w, h) {
  const g = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    const yy = y0 + (j + 0.5) / PX;
    const xs = [];
    for (const poly of polys) for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
      if ((ay <= yy) !== (by <= yy)) xs.push([ax + ((yy - ay) / (by - ay)) * (bx - ax), by > ay ? 1 : -1]);
    }
    xs.sort((a, b) => a[0] - b[0]);
    let wind = 0;
    for (let k = 0; k < xs.length - 1; k++) {
      wind += xs[k][1];
      if (wind === 0) continue;
      const a = Math.max(0, Math.ceil((xs[k][0] - x0) * PX - 0.5)), b = Math.min(w - 1, Math.floor((xs[k + 1][0] - x0) * PX - 0.5));
      for (let i = a; i <= b; i++) g[j * w + i] = 1;
    }
  }
  return g;
}

function edt(g, w, h) {
  const INF = 1e12, f = new Float64Array(Math.max(w, h)), d = new Float64Array(w * h), out = new Float64Array(w * h);
  const one = (n, get, set) => {
    const v = new Int32Array(n), z = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) f[i] = get(i);
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s;
      while ((s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])) <= z[k]) k--;
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; set(q, (q - v[k]) ** 2 + f[v[k]]); }
  };
  for (let i = 0; i < w; i++) one(h, (j) => (g[j * w + i] ? INF : 0), (j, val) => (d[j * w + i] = val));
  for (let j = 0; j < h; j++) one(w, (i) => d[j * w + i], (i, val) => (out[j * w + i] = Math.sqrt(val)));
  return out;
}

const r1 = (n) => Math.round(n * 10) / 10;

function cloudParts(polys) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of polys) for (const [x, y] of p) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  if (!isFinite(minX)) return { domes: [], bounds: [0, 0, 0, 0] };
  const pad = 4, x0 = minX - pad, y0 = minY - pad;
  const w = Math.ceil((maxX - minX + 2 * pad) * PX), h = Math.ceil((maxY - minY + 2 * pad) * PX);
  const g = rasterize(polys, x0, y0, w, h);

  const dist = edt(g, w, h);
  const D = (i) => dist[i] / PX; // depth inside the glyph, in units

  // Counters (the holes in a, e, g, o...) must stay open: find them by
  // flooding the outside in from the border, then measure how far every
  // point is from the nearest counter.
  const outside = new Uint8Array(w * h), stack = [];
  for (let i = 0; i < w; i++) stack.push(i, (h - 1) * w + i);
  for (let j = 0; j < h; j++) stack.push(j * w, j * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (outside[i] || g[i]) continue;
    outside[i] = 1;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) stack.push(i - 1); if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w); if (y < h - 1) stack.push(i + w);
  }
  const notHole = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) notHole[i] = g[i] || outside[i] ? 1 : 0;
  const holeDist = edt(notHole, w, h);
  const toHole = (i) => holeDist[i] / PX;
  const HOLE_SWELL = 1.2; // how far a billow may swell into a counter

  // Local stroke half-width: the deepest point within a few units.
  const R = Math.round(4 * PX), thick = new Float64Array(w * h), tmp = new Float64Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let m = 0;
    for (let k = Math.max(0, i - R); k <= Math.min(w - 1, i + R); k++) m = Math.max(m, dist[j * w + k]);
    tmp[j * w + i] = m;
  }
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
    let m = 0;
    for (let k = Math.max(0, j - R); k <= Math.min(h - 1, j + R); k++) m = Math.max(m, tmp[k * w + i]);
    thick[j * w + i] = m / PX;
  }

  const rand = rng(Math.round(minX * 131 + minY * 17 + w * 7));
  const puffs = [];
  const clash = (cx, cy, r, k) => puffs.some((p) => Math.hypot(p[0] - cx, p[1] - cy) < k * Math.min(p[2], r) + 0.25 * Math.abs(p[2] - r));
  const at = (i) => [x0 + ((i % w) + 0.5) / PX, y0 + (Math.floor(i / w) + 0.5) / PX];

  // 1. Core billows along each stroke's spine, as wide as the stroke there.
  const core = [];
  for (let i = 0; i < w * h; i++) if (g[i] && D(i) > 1.2) core.push(i);
  core.sort((a, b) => dist[b] - dist[a]);
  for (const i of core) {
    const [cx, cy] = at(i);
    const r = Math.min(D(i) + INFLATE, toHole(i) + HOLE_SWELL);
    if (!clash(cx, cy, r, 1.35)) puffs.push([r1(cx), r1(cy), r1(r)]);
  }
  const nCore = puffs.length;

  // 2. Edge billows: overlapping cumulus heads sitting on the outline, each
  //    centred a little inside it so roughly 40% of it swells past the edge.
  //    Their size follows the stroke, with some variety, so edges billow.
  const edge = [];
  for (let i = 0; i < w * h; i++) {
    if (!g[i]) continue;
    const t = thick[i];
    const r = Math.min(EDGE_MAX, Math.max(EDGE_MIN, t * 1.45));
    const d = D(i);
    if (d > 0.42 * r && d < 0.68 * r) edge.push(i);
  }
  for (let k = edge.length - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); [edge[k], edge[j]] = [edge[j], edge[k]]; }
  for (const i of edge) {
    const [cx, cy] = at(i);
    const base = Math.min(EDGE_MAX, Math.max(EDGE_MIN, thick[i] * 1.45));
    const r = Math.min(base * (0.8 + rand() * 0.4), toHole(i) + HOLE_SWELL);
    if (r < EDGE_MIN * 0.6) continue;
    if (D(i) < 0.42 * r || D(i) > 0.75 * r) continue;
    if (!puffs.slice(nCore).some((p) => Math.hypot(p[0] - cx, p[1] - cy) < 1.15 * Math.min(p[2], r))) puffs.push([r1(cx), r1(cy), r1(r)]);
  }
  const domes = puffs;
  return { domes, bounds: [r1(minX), r1(minY), r1(maxX - minX), r1(maxY - minY)] };
}

// The glyph outline itself, curves kept, in drawing units.
function pathString(cmds, scale, ox) {
  const X = (v) => r1(ox + v * scale), Y = (v) => r1(-v * scale);
  let d = "";
  for (const { command, args } of cmds) {
    if (command === "moveTo") d += `M${X(args[0])} ${Y(args[1])}`;
    else if (command === "lineTo") d += `L${X(args[0])} ${Y(args[1])}`;
    else if (command === "quadraticCurveTo") d += `Q${X(args[0])} ${Y(args[1])} ${X(args[2])} ${Y(args[3])}`;
    else if (command === "bezierCurveTo") d += `C${X(args[0])} ${Y(args[1])} ${X(args[2])} ${Y(args[3])} ${X(args[4])} ${Y(args[5])}`;
    else if (command === "closePath") d += "Z";
  }
  return d;
}

const fonts = {
  false: fontkit.openSync(path.join(files, "fraunces-latin-full-normal.woff2")).getVariation(ROMAN),
  true: fontkit.openSync(path.join(files, "fraunces-latin-full-italic.woff2")).getVariation(ITALIC),
};

const out = [];
for (const word of WORDS) {
  const font = fonts[word.italic];
  const scale = EM / font.unitsPerEm;
  const run = font.layout(word.text);
  let pen = 0;
  const letters = [];
  run.glyphs.forEach((glyph, i) => {
    const polys = flatten(glyph.path.commands, scale, pen + (run.positions[i].xOffset || 0) * scale);
    const ox = pen + (run.positions[i].xOffset || 0) * scale;
    const { domes, bounds } = cloudParts(polys);
    letters.push({ ch: String.fromCodePoint(...glyph.codePoints), d: pathString(glyph.path.commands, scale, ox), box: bounds, domes });
    pen += run.positions[i].xAdvance * scale + TRACK;
  });
  let minX = Infinity, maxX = -Infinity;
  for (const l of letters) if (l.box[2]) { minX = Math.min(minX, l.box[0] - EDGE); maxX = Math.max(maxX, l.box[0] + l.box[2] + EDGE); }
  const m = 4;
  out.push({ text: word.text, line: word.line, italic: word.italic, box: [r1(minX - m), r1(maxX - minX + 2 * m)], letters });
}
// One vertical frame for every word so baselines line up.
const TOP = -100, BOTTOM = 36;
for (const w of out) { w.viewBox = [w.box[0], TOP, w.box[1], BOTTOM - TOP]; delete w.box; }

const n = (k) => out.reduce((s, w) => s + w.letters.reduce((t, l) => t + l[k].length, 0), 0);
const header = `/* Generated by scripts/cloud-letters/build.mjs from Fraunces (roman wght 600, italic wght 400, SOFT 50, WONK 1). Do not edit by hand. */\n`;
const types = `export type Puff = [x: number, y: number, r: number];
export type CloudLetter = { ch: string; d: string; box: [number, number, number, number]; domes: Puff[] };
export type CloudWord = { text: string; line: number; italic: boolean; viewBox: [number, number, number, number]; letters: CloudLetter[] };
/** Soft outset of each outline, in drawing units. */
export const CLOUD_INFLATE = ${INFLATE};
`;
const target = new URL("../../components/explore/cloudLetters.data.ts", import.meta.url);
writeFileSync(target, header + types + `export const cloudWords: CloudWord[] = ${JSON.stringify(out)};\n`);
console.log(`wrote ${out.length} words: ${n("domes")} puffs`);
