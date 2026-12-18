/*
  Builds the cloud lettering for the homepage hero.

  Every letter is drawn from Fraunces (the approved headline face) at its
  softest, heaviest cut, then filled with overlapping "puffs": circles that sit
  on the letter's spine and are as wide as the stroke there. Drawn together
  they read as the Fraunces letter sculpted from billowing cloud.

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
const PX = 2.2; // raster pixels per output unit
const AXES = { wght: 720, SOFT: 100, opsz: 48, WONK: 0 };
const TRACK = 0.06 * EM; // clouds are plumper than ink: open the spacing a little
const MIN_R = 0.066 * EM; // thin hairlines still get a full puff

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function flatten(cmds, scale, ox) {
  const polys = [];
  let cur = null, x = 0, y = 0;
  const P = (px, py) => [ox + px * scale, -py * scale];
  for (const { command, args } of cmds) {
    if (command === "moveTo") { cur = [P(args[0], args[1])]; polys.push(cur); [x, y] = args; }
    else if (command === "lineTo") { cur.push(P(args[0], args[1])); [x, y] = args; }
    else if (command === "quadraticCurveTo") {
      const [cx, cy, ex, ey] = args;
      for (let t = 1; t <= 8; t++) { const u = t / 8, a = (1 - u) ** 2, b = 2 * u * (1 - u), c = u * u; cur.push(P(a * x + b * cx + c * ex, a * y + b * cy + c * ey)); }
      [x, y] = [ex, ey];
    } else if (command === "bezierCurveTo") {
      const [c1x, c1y, c2x, c2y, ex, ey] = args;
      for (let t = 1; t <= 10; t++) { const u = t / 10, v = 1 - u; cur.push(P(v ** 3 * x + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u ** 3 * ex, v ** 3 * y + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u ** 3 * ey)); }
      [x, y] = [ex, ey];
    }
  }
  return polys;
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

// Exact Euclidean distance (pixels) from each inside pixel to the outside.
function edt(g, w, h) {
  const INF = 1e12, f = new Float64Array(Math.max(w, h)), d = new Float64Array(w * h);
  const out = new Float64Array(w * h);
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

function puffsFor(polys, rand) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of polys) for (const [x, y] of p) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  if (!isFinite(minX)) return [];
  const pad = 2, x0 = minX - pad, y0 = minY - pad;
  const w = Math.ceil((maxX - minX + 2 * pad) * PX), h = Math.ceil((maxY - minY + 2 * pad) * PX);
  const g = rasterize(polys, x0, y0, w, h);
  const dist = edt(g, w, h);
  // Counters (the holes in a, e, o...) must stay open: find outside pixels
  // that can't reach the border, and keep puffs from spilling into them.
  const outside = new Uint8Array(w * h);
  const stack = [];
  for (let i = 0; i < w; i++) stack.push(i, (h - 1) * w + i);
  for (let j = 0; j < h; j++) stack.push(j * w, j * w + w - 1);
  while (stack.length) {
    const i = stack.pop();
    if (outside[i] || g[i]) continue;
    outside[i] = 1;
    const x = i % w, y = (i - x) / w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w);
    if (y < h - 1) stack.push(i + w);
  }
  const hole = new Uint8Array(w * h);
  let hasHole = false;
  for (let i = 0; i < w * h; i++) if (!g[i] && !outside[i]) { hole[i] = 1; hasHole = true; }
  // Distance to the nearest hole pixel (EDT of the inverse mask).
  const toHole = hasHole ? edt(hole.map((v) => 1 - v), w, h) : null;
  const cand = [];
  for (let i = 0; i < w * h; i++) if (g[i] && dist[i] > 0.9) cand.push(i);
  cand.sort((a, b) => dist[b] - dist[a]);
  const puffs = [];
  for (const i of cand) {
    const cx = x0 + ((i % w) + 0.5) / PX, cy = y0 + (Math.floor(i / w) + 0.5) / PX;
    const d = dist[i] / PX;
    let r = Math.max(d * 1.16, MIN_R);
    if (toHole) r = Math.min(r, (toHole[i] / PX) * 0.92);
    if (r < MIN_R * 0.55) continue;
    let ok = true;
    for (const p of puffs) {
      const dd = Math.hypot(p[0] - cx, p[1] - cy);
      if (dd < 0.95 * p[2] + 0.3 * r) { ok = false; break; }
    }
    if (ok) puffs.push([cx, cy, r]);
  }
  // Billow: vary the size a little and nudge each puff, so no two letters
  // look stamped from the same mould.
  return puffs.map(([x, y, r]) => {
    const k = 0.9 + rand() * 0.24;
    return [+(x + (rand() - 0.5) * r * 0.25).toFixed(1), +(y + (rand() - 0.5) * r * 0.25).toFixed(1), +(r * k).toFixed(1)];
  });
}

const fonts = {
  false: fontkit.openSync(path.join(files, "fraunces-latin-full-normal.woff2")).getVariation(AXES),
  true: fontkit.openSync(path.join(files, "fraunces-latin-full-italic.woff2")).getVariation(AXES),
};

const out = [];
let seed = 7;
for (const word of WORDS) {
  const font = fonts[word.italic];
  const scale = EM / font.unitsPerEm;
  const run = font.layout(word.text);
  let pen = 0;
  const letters = [];
  run.glyphs.forEach((glyph, i) => {
    const polys = flatten(glyph.path.commands, scale, pen + (run.positions[i].xOffset || 0) * scale);
    const puffs = puffsFor(polys, rng(seed++ * 7919));
    letters.push({ ch: String.fromCodePoint(...glyph.codePoints), puffs });
    pen += run.positions[i].xAdvance * scale + TRACK;
  });
  // Frame the word tightly around its puffs.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const l of letters) for (const [x, y, r] of l.puffs) { minX = Math.min(minX, x - r); maxX = Math.max(maxX, x + r); minY = Math.min(minY, y - r); maxY = Math.max(maxY, y + r); }
  const m = 4;
  out.push({
    text: word.text,
    line: word.line,
    italic: word.italic,
    // Shared vertical frame for every word so baselines line up:
    // cap height above the baseline, descenders below.
    box: [+(minX - m).toFixed(1), +(maxX - minX + 2 * m).toFixed(1)],
    yFrame: [Math.min(minY, -92) - m, Math.max(maxY, 34) + m].map((v) => +v.toFixed(1)),
    letters: letters.map((l) => ({ ch: l.ch, puffs: l.puffs })),
  });
}
// One vertical frame for all words.
const top = Math.min(...out.map((w) => w.yFrame[0])), bottom = Math.max(...out.map((w) => w.yFrame[1]));
for (const w of out) { w.viewBox = [w.box[0], top, w.box[1], +(bottom - top).toFixed(1)]; delete w.box; delete w.yFrame; }

const total = out.reduce((n, w) => n + w.letters.reduce((m, l) => m + l.puffs.length, 0), 0);
const header = `/* Generated by scripts/cloud-letters/build.mjs from Fraunces (wght 720, SOFT 100, opsz 48). Do not edit by hand. ${total} puffs. */\n`;
const types = `export type Puff = [x: number, y: number, r: number];\nexport type CloudWord = { text: string; line: number; italic: boolean; viewBox: [number, number, number, number]; letters: { ch: string; puffs: Puff[] }[] };\n`;
const target = new URL("../../components/explore/cloudLetters.data.ts", import.meta.url);
writeFileSync(target, header + types + `export const cloudWords: CloudWord[] = ${JSON.stringify(out)};\n`);
console.log(`wrote ${out.length} words, ${total} puffs`);
for (const w of out) console.log(w.text, w.viewBox, w.letters.map((l) => l.puffs.length).join(","));
