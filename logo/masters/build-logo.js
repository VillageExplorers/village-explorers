// Village Explorers logo system: approved Logo A (26 Nov 2026). Geometry is final; do not redesign.
// Builds: editable live-text masters, outlined production SVGs, print SVGs, favicon SVGs, and a render manifest.
// usage: node build-logo.js            (run from anywhere; paths are relative to this file)
const fs = require('fs');
const path = require('path');

const LOGO = path.resolve(__dirname, '..');
const dir = (...p) => { const d = path.join(LOGO, ...p); fs.mkdirSync(d, { recursive: true }); return d; };
const GLYPHS = JSON.parse(fs.readFileSync(path.join(__dirname, 'wordmark-glyphs.json'), 'utf8'));

const C = { forest: '#304D3B', honey: '#EAC66B', clay: '#D58B70', parch: '#F7F3E8', black: '#000000', white: '#FFFFFF' };

/* ---------- Symbol geometry (64-unit grid), approved ---------- */
const LEAF = 'M10 54C7.5 37 19 17.5 43 15C45 33 31 54.5 10 54Z';
const DOTS = [[15.5, 48.5, 2.4], [19.16, 43.31, 2.2], [23.63, 37.75, 2.0], [28.91, 31.81, 1.8], [35, 25.5, 1.6]];
const SPARK = 'M52 1.5Q53 7 58.5 8Q53 9 52 14.5Q51 9 45.5 8Q51 7 52 1.5Z';
const STEM = 'M10 54C8.6 56.6 7 58.6 4.6 60.6';
const SEED = [57.5, 19.5, 2.4];
const circ = (x, y, r) => `M${(x - r).toFixed(2)} ${y}a${r} ${r} 0 1 0 ${(2 * r).toFixed(2)} 0a${r} ${r} 0 1 0 ${(-2 * r).toFixed(2)} 0Z`;

function symbol(o) {
  const b = o.boost || 0;
  const dots = DOTS.map(([x, y, r]) => [x, y, +(r + b).toFixed(2)]);
  let s = '';
  if (o.stem !== false) s += `<path d="${STEM}" fill="none" stroke="${o.leaf}" stroke-width="${+(2.6 + b).toFixed(2)}" stroke-linecap="round"/>`;
  if (o.dots === 'hole') s += `<path fill-rule="evenodd" fill="${o.leaf}" d="${LEAF}${dots.map(d => circ(...d)).join('')}"/>`;
  else s += `<path fill="${o.leaf}" d="${LEAF}"/>` + dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${o.dots}"/>`).join('');
  s += `<path fill="${o.spark}" d="${SPARK}"/>`;
  if (o.seed) s += `<circle cx="${SEED[0]}" cy="${SEED[1]}" r="${+(SEED[2] + b).toFixed(2)}" fill="${o.seed}"/>`;
  return s;
}
const mono = c => ({ leaf: c, dots: 'hole', spark: c, seed: null, text: c });
const SCHEME = {
  color:     { leaf: C.forest, dots: C.honey, spark: C.honey, seed: C.clay, text: C.forest },
  reversed:  { leaf: C.parch, dots: 'hole', spark: C.honey, seed: C.clay, text: C.parch },
  sage:      { leaf: C.forest, dots: C.honey, spark: C.forest, seed: null, text: C.forest },
  forest:    mono(C.forest),
  parchment: mono(C.parch),
  black:     mono(C.black),
  white:     mono(C.white),
  print2:    { leaf: C.forest, dots: C.honey, spark: C.honey, seed: C.honey, text: C.forest }, // two inks: forest + honey
};

/* ---------- Wordmark ---------- */
const TYPE_STYLE = `font-variation-settings:'SOFT' 50,'WONK' 1,'opsz' 72`;
const FONT_IMPORT = `<style>@import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,100..900,0..100,0..1;1,9..144,100..900,0..100,0..1&amp;display=swap');</style>`;
const TITTLE = 'M0 4C0 1.6 1.6 0 4 0C4 2.4 2.4 4 0 4Z';
const tittle = (cx, cy, size, fill) => { const k = size / 4; return `<path fill="${fill}" transform="translate(${(cx - size / 2).toFixed(2)} ${(cy - size / 2).toFixed(2)}) scale(${k.toFixed(3)})" d="${TITTLE}"/>`; };

// Pen positions measured in the browser from the approved live-text render (includes kerning).
const POS = {
  h_village: [0, 19.42, 28.09, 37.09, 45.81, 61.41, 77.56],
  h_explorers: [99.92, 118.17, 134.3, 149.3, 157.73, 172.5, 185.25, 198.75, 211.52],
  s_village: [0, 23.3, 33.7, 44.52, 54.98, 73.69, 93.08],
  s_explorers: [0, 21.89, 41.27, 59.27, 69.38, 87.09, 102.39, 118.61, 133.92],
};
// Outline a word: font units -> SVG user units, baked into absolute coordinates.
function outlineWord(face, pos, x0, base, size) {
  const g = GLYPHS[face], k = size / g.upm;
  const r = v => (+v.toFixed(3)).toString();
  return g.glyphs.map((gl, i) => {
    const X = v => r(x0 + pos[i] + v * k), Y = v => r(base - v * k);
    const toks = gl.d.match(/[A-Za-z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    let cmd = '', n = 0, out = '';
    for (const t of toks) {
      if (/[A-Za-z]/.test(t)) {
        if (t !== t.toUpperCase()) throw new Error('relative path command in glyph ' + gl.name);
        cmd = t; n = 0; out += t; continue;
      }
      const v = +t;
      const val = cmd === 'H' ? X(v) : cmd === 'V' ? Y(v) : (n % 2 === 0 ? X(v) : Y(v));
      out += (n > 0 || /[0-9.]$/.test(out) ? ' ' : '') + val; n++;
    }
    return out;
  }).join('');
}
const liveText = (x, y, size, fill, inner) =>
  `<text x="${x}" y="${y}" font-family="Fraunces, Georgia, serif" font-size="${size}" fill="${fill}" style="${TYPE_STYLE}">${inner}</text>`;

const H = { w: 302, h: 64, tx: 74, base: 43, fs: 30, iX: 19.42, iW: 8.69, gap: 7.5 };
const S = { w: 170, h: 160, sym: 72, fs: 36, b1: 110, b2: 148, vW: 110.91, eW: 150.93, eX0: -1, iX: 23.3, iW: 10.42 };

function horizontal(sc, { boost = 0, outline = true } = {}) {
  const s = SCHEME[sc], tx = H.tx;
  const ti = tittle(tx + H.iX + 0.486 * H.iW, H.base - 0.61 * H.fs, 0.19 * H.fs, s.text);
  const words = outline
    ? `<path fill="${s.text}" d="${outlineWord('roman', POS.h_village, tx, H.base, H.fs)}"/><path fill="${s.text}" d="${outlineWord('italic', POS.h_explorers, tx, H.base, H.fs)}"/>`
    : liveText(tx, H.base, H.fs, s.text, `<tspan font-weight="620">V&#305;llage</tspan><tspan dx="${H.gap}" font-style="italic" font-weight="480">Explorers</tspan>`);
  return `<g>${symbol({ ...s, boost })}</g>${words}${ti}`;
}
function stacked(sc, { boost = 0, outline = true } = {}) {
  const s = SCHEME[sc], k = S.sym / 64, sx = (S.w - S.sym) / 2;
  const vx = +((S.w - S.vW) / 2).toFixed(2), ex = +((S.w - S.eW) / 2 - S.eX0).toFixed(2);
  const ti = tittle(vx + S.iX + 0.486 * S.iW, S.b1 - 0.61 * S.fs, 0.19 * S.fs, s.text);
  const words = outline
    ? `<path fill="${s.text}" d="${outlineWord('roman', POS.s_village, vx, S.b1, S.fs)}"/><path fill="${s.text}" d="${outlineWord('italic', POS.s_explorers, ex, S.b2, S.fs)}"/>`
    : liveText(vx, S.b1, S.fs, s.text, `<tspan font-weight="620">V&#305;llage</tspan>`) + liveText(ex, S.b2, S.fs, s.text, `<tspan font-style="italic" font-weight="480">Explorers</tspan>`);
  return `<g transform="translate(${sx} 0) scale(${k})">${symbol({ ...s, boost })}</g>${words}${ti}`;
}
const symbolOnly = (sc, { boost = 0 } = {}) => symbol({ ...SCHEME[sc], boost });

/* ---------- Favicons (own grids) ---------- */
function fav16() {
  return `<rect width="16" height="16" rx="3.5" fill="${C.forest}"/>` +
    `<path fill-rule="evenodd" fill="${C.parch}" d="M3 13.4C2.6 8.8 5.4 5.4 10 5C10.4 9.6 7.4 13.4 3 13.4Z${circ(5.1, 11.2, 0.95)}${circ(7.3, 8.5, 0.9)}"/>` +
    `<path fill="${C.honey}" d="M12.8 1Q13.15 2.85 15 3.2Q13.15 3.55 12.8 5.4Q12.45 3.55 10.6 3.2Q12.45 2.85 12.8 1Z"/>`;
}
function favN(n) {
  const cfg = n === 32 ? { k: 0.45, tx: 1.15, ty: 3.4, stem: false, boost: 0.5 } : { k: 0.61, tx: 4.05, ty: 5.1, stem: true, boost: 0.3 };
  return `<rect width="${n}" height="${n}" rx="${n * 0.22}" fill="${C.forest}"/>` +
    `<g transform="translate(${cfg.tx} ${cfg.ty}) scale(${cfg.k})">${symbol({ leaf: C.parch, dots: 'hole', spark: C.honey, seed: null, stem: cfg.stem, boost: cfg.boost })}</g>`;
}

/* ---------- Writers ---------- */
const VB = { horizontal: [0, 0, H.w, H.h], stacked: [0, 0, S.w, S.h], symbol: [2, 0, 60, 63] };
const BUILD = { horizontal, stacked, symbol: symbolOnly };
const svgDoc = (vb, body, title, font) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" width="${vb[2]}" height="${vb[3]}" role="img" aria-labelledby="t"><title id="t">${title}</title>${font ? FONT_IMPORT : ''}${body}</svg>\n`;
const manifest = { png: [], pdf: [], favicon: [], verify: [] };
const put = (file, content) => { fs.writeFileSync(file, content); return path.relative(LOGO, file).replace(/\\/g, '/'); };

const LAYOUTS = ['horizontal', 'stacked', 'symbol'];
const PROD = ['color', 'reversed', 'sage', 'forest', 'parchment', 'black', 'white'];
const PNG_W = { horizontal: [600, 1200, 2400], stacked: [400, 800, 1600], symbol: [256, 512, 1024] };
const TITLE = { horizontal: 'Village Explorers', stacked: 'Village Explorers', symbol: 'Village Explorers trail-vein leaf' };

// 1. Editable masters (live Fraunces text) — wordmarks only; the symbol has no text.
const mDir = dir('masters', 'live-text');
for (const l of ['horizontal', 'stacked']) for (const sc of PROD) {
  const rel = put(path.join(mDir, `ve-${l}-${sc}-live.svg`), svgDoc(VB[l], BUILD[l](sc, { outline: false }), TITLE[l], true));
  if (sc === 'color' || sc === 'reversed') manifest.verify.push({ live: rel, outlined: `production/svg/ve-${l}-${sc}.svg`, layout: l, scheme: sc });
}
for (const [l, sc] of [['horizontal', 'print2'], ['stacked', 'forest']])
  put(path.join(mDir, `ve-print-${l}-${sc === 'print2' ? '2color' : sc}-live.svg`), svgDoc(VB[l], BUILD[l](sc, { outline: false, boost: 0.4 }), TITLE[l], true));

// 2. Production (outlined)
const pSvg = dir('production', 'svg'); dir('production', 'png');
for (const l of LAYOUTS) for (const sc of PROD) {
  const rel = put(path.join(pSvg, `ve-${l}-${sc}.svg`), svgDoc(VB[l], BUILD[l](sc), TITLE[l]));
  manifest.png.push({ svg: rel, w: VB[l][2], h: VB[l][3], widths: PNG_W[l], out: `production/png/ve-${l}-${sc}` });
}

// 3. Print (outlined, dots/stem +0.4 for ink spread)
const PRINT = { print2: '2color', forest: 'forest', black: 'black', white: 'white' };
const PRINT_MM = { horizontal: 120, stacked: 70, symbol: 40 };
const prSvg = dir('print', 'svg'); dir('print', 'pdf');
for (const l of LAYOUTS) for (const [sc, name] of Object.entries(PRINT)) {
  const rel = put(path.join(prSvg, `ve-print-${l}-${name}.svg`), svgDoc(VB[l], BUILD[l](sc, { boost: 0.4 }), TITLE[l] + ' (print)'));
  manifest.pdf.push({ svg: rel, w: VB[l][2], h: VB[l][3], mm: PRINT_MM[l], out: `print/pdf/ve-print-${l}-${name}.pdf`, dark: name === 'white' });
}

// 4. Favicons
const fDir = dir('favicons');
put(path.join(fDir, 'favicon-16.svg'), svgDoc([0, 0, 16, 16], fav16(), 'Village Explorers'));
for (const n of [32, 48]) put(path.join(fDir, `favicon-${n}.svg`), svgDoc([0, 0, n, n], favN(n), 'Village Explorers'));
manifest.favicon = [16, 32, 48].map(n => ({ svg: `favicons/favicon-${n}.svg`, n, out: `favicons/favicon-${n}.png` }));

fs.writeFileSync(path.join(__dirname, 'render-manifest.json'), JSON.stringify(manifest, null, 1));
console.log('masters', fs.readdirSync(mDir).length, '| production svg', fs.readdirSync(pSvg).length, '| print svg', fs.readdirSync(prSvg).length, '| favicons', 3);

module.exports = { horizontal, stacked, symbolOnly, fav16, favN, tittle, outlineWord, SCHEME, VB, H, S, C, TYPE_STYLE };
