// Rewrites section 7 (logo) and the sample header/footer of the homepage system page from the final outlined artwork.
// usage: node update-page.js <page.html>
const fs = require('fs');
const path = require('path');
const B = require('./build-logo.js');
const { horizontal, stacked, symbolOnly, fav16, favN, tittle, outlineWord, SCHEME, VB, H, C } = B;

const PAGE = process.argv[2];
const LOGO = path.resolve(__dirname, '..');
const vb = l => VB[l].join(' ');
const L = 'Village Explorers logo';
const inl = (v, body, cls, label, style = '') => `<svg class="${cls}" viewBox="${v}" role="img" aria-label="${label}"${style ? ` style="${style}"` : ''}>${body}</svg>`;
const count = rel => fs.readdirSync(path.join(LOGO, rel)).length;

const grid = Array.from({ length: 9 }, (_, i) => i * 8).map(v =>
  `<line x1="${v}" y1="0" x2="${v}" y2="64" stroke="var(--ve-border)" stroke-width=".25"/><line x1="0" y1="${v}" x2="64" y2="${v}" stroke="var(--ve-border)" stroke-width=".25"/>`).join('');
const guide = `<path d="M15.5 48.5Q22 38.5 35 25.5L43 15" fill="none" stroke="${C.clay}" stroke-width=".35" stroke-dasharray="1 1"/>`;
const zoom = `<path fill="${C.forest}" d="${outlineWord('roman', [0, 19.42, 28.09, 37.09, 45.81, 61.41, 77.56], 0, H.base, H.fs)}"/>` +
  tittle(H.iX + 0.486 * H.iW, H.base - 0.61 * H.fs, 0.19 * H.fs, C.forest);

const bgTile = (label, cls, sc) => `
      <div class="bg-tile ${cls}">
        <span class="bg-name">${label}</span>
        ${inl(vb('horizontal'), horizontal(sc), 'lk-h', L)}
        <div class="bg-pair">${inl(vb('stacked'), stacked(sc), 'lk-s', L)}${inl(vb('symbol'), symbolOnly(sc), 'lk-y', 'Trail-vein leaf')}</div>
      </div>`;
const monoTile = (sc, bg, label) => `<div class="mono-tile" style="background:${bg}">${inl(vb('horizontal'), horizontal(sc), 'lk-h', L)}<span>${label}</span></div>`;

const pkg = [
  ['production/svg', 'Outlined SVG', 'Web, apps, documents. No fonts needed.'],
  ['production/png', 'Transparent PNG', '3 widths each: 600 / 1200 / 2400 px for horizontal'],
  ['print/pdf', 'Vector PDF', 'Real size, two-ink and one-ink, heavier dots for ink spread'],
  ['print/svg', 'Print SVG', 'Same artwork as the PDFs'],
  ['favicons', 'Favicons', '16 / 32 / 48 px as SVG and PNG, plus favicon.ico'],
  ['masters/live-text', 'Editable masters', 'Live Fraunces text, for future brand work only'],
].map(([rel, name, use]) => `<tr><td><code>logo/${rel}/</code></td><td>${name}</td><td class="ratio">${count(rel)}</td><td>${use}</td></tr>`).join('');

const section = `<!-- 7. Logo system -->
<section class="spec" id="logo">
  <div class="spec-head">
    <span class="num">7 · Logo</span>
    <h2>Logo system: the trail-vein leaf</h2>
    <p class="lede">Concept A, refined and approved. It keeps the same leaf, the dotted trail running up its vein, the honey spark past the tip and the clay seed. The wordmark is now outlined vector artwork, so every file renders the same with or without Fraunces installed.</p>
    <div class="meta"><span class="chip forest lock">Final · 26 Nov 2026</span><span class="chip forest lock">Wordmark outlined</span><span class="chip sage">In use on the sample header and footer</span></div>
  </div>

  <div class="lk-hero">${inl(vb('horizontal'), horizontal('color'), 'lk-hero-art', L)}</div>

  <div class="lk-split">
    <figure class="lk-construct">
      ${inl('0 0 64 64', grid + symbolOnly('color') + guide, 'construct', 'Construction drawing of the trail-vein leaf on an 8-unit grid')}
      <figcaption>Drawn on a 64-unit grid. The dashed clay guide shows the trail's path out through the tip to the spark.</figcaption>
    </figure>
    <div class="lk-notes">
      <div><b>Leaf</b>Base and tip sit on one diagonal. One side is slightly fuller than the other, so it reads as a real leaf and not a teardrop. A short stem anchors it to the ground.</div>
      <div><b>Trail vein</b>Five dots, 2.4 down to 1.6 units, spaced further apart as they climb. The trail recedes like a path into the distance.</div>
      <div><b>Spark</b>A four-point star with concave sides, kept clear of the tip: the discovery at the end of the trail.</div>
      <div><b>Seed</b>Clay dot, full-colour version only. In two-ink print it moves to honey.</div>
      <div><b>Negative space</b>In one-colour and reversed versions the trail is cut out of the leaf.</div>
    </div>
  </div>

  <h3 class="lk-sub">Lettering</h3>
  <div class="lk-letter">
    <div class="lk-zoom">${inl('15 16 18 22', zoom, 'lk-zoom-art', 'Enlarged i with a leaf in place of its dot, outlined')}</div>
    <div class="lk-notes">
      <div><b>Leaf tittle</b>The dot on the i is a tiny copy of the symbol's leaf, at the same angle.</div>
      <div><b>Softened Fraunces</b>Optical size 72, Soft 50, Wonky on. Outlined from the official Fraunces variable font (SIL Open Font License).</div>
      <div><b>Roman + italic</b>"Village" roman 620, "Explorers" italic 480, matching the homepage headline pattern.</div>
      <div><b>Verified</b>Outlines placed at the approved render's pen positions, kerning included. Checked against the live text at 8× scale: under 1 px of edge difference.</div>
    </div>
  </div>

  <h3 class="lk-sub">Core lockups</h3>
  <div class="lk-grid">
    <figure class="lk-card wide"><div class="lk-stage">${inl(vb('horizontal'), horizontal('color'), 'lk-h', L)}</div><figcaption><b>Primary horizontal</b>Default for site header, email, documents. Min width 120px / 30mm.</figcaption></figure>
    <figure class="lk-card"><div class="lk-stage">${inl(vb('stacked'), stacked('color'), 'lk-s', L)}</div><figcaption><b>Stacked</b>Square spaces: avatars, packet covers. Min width 80px / 22mm.</figcaption></figure>
    <figure class="lk-card"><div class="lk-stage">${inl(vb('symbol'), symbolOnly('color'), 'lk-y big', 'Trail-vein leaf')}</div><figcaption><b>Standalone leaf</b>App icon, stamps, card corners. Min 16px / 6mm.</figcaption></figure>
    <figure class="lk-card"><div class="lk-stage" style="background:var(--ve-forest)">${inl(vb('stacked'), stacked('reversed'), 'lk-s', L)}</div><figcaption><b>Dark background</b>Parchment artwork, cut-out trail, honey spark, clay seed.</figcaption></figure>
    <figure class="lk-card"><div class="lk-stage fav-stage">
      <div class="fav-row">
        <span class="fav-cell">${inl('0 0 16 16', fav16(), 'fav1', '16px favicon', 'width:16px;height:16px')}<small>16</small></span>
        <span class="fav-cell">${inl('0 0 32 32', favN(32), 'fav1', '32px favicon', 'width:32px;height:32px')}<small>32</small></span>
        <span class="fav-cell">${inl('0 0 48 48', favN(48), 'fav1', '48px favicon', 'width:48px;height:48px')}<small>48</small></span>
      </div>
      <div class="fav-row">${inl('0 0 16 16', fav16(), 'fav-big', '16px favicon enlarged')}${inl('0 0 32 32', favN(32), 'fav-big', '32px favicon enlarged')}${inl('0 0 48 48', favN(48), 'fav-big', '48px favicon enlarged')}</div>
    </div><figcaption><b>Favicons</b>Actual size, then enlarged. SVG, PNG and a multi-size favicon.ico.</figcaption></figure>
  </div>

  <h3 class="lk-sub">One-colour versions</h3>
  <div class="mono-grid">
    ${monoTile('forest', 'var(--ve-parchment)', 'Forest')}
    ${monoTile('black', '#FFFFFF', 'Black')}
    ${monoTile('white', '#1F1F1F', 'White')}
    ${monoTile('parchment', 'var(--ve-forest)', 'Parchment')}
  </div>

  <h3 class="lk-sub">On brand backgrounds</h3>
  <div class="bg-grid">${bgTile('Parchment', 'on-parch', 'color')}${bgTile('Sage Meadow', 'on-sage', 'sage')}${bgTile('Deep Forest', 'on-forest', 'reversed')}
  </div>
  <p class="lk-rule">On sage the spark switches to forest and the seed is dropped, because honey on sage is too faint (1.5 : 1).</p>

  <h3 class="lk-sub">In print</h3>
  <div class="apps">
    <div class="app packet">
      <div class="packet-top">${inl(vb('horizontal'), horizontal('print2', { boost: 0.4 }), 'lk-h', L)}<span class="eyebrow">Week 14 · Learning packet</span></div>
      <h4>Things That Grow</h4>
      <p>Five activities · ages 3–5 · printed on recycled card</p>
    </div>
    <div class="app card-corner">
      <div class="cc-head">${inl(vb('symbol'), symbolOnly('print2', { boost: 0.4 }), 'cc-sym', 'Trail-vein leaf')}<span>Activity 3 of 5</span></div>
      <h4>Pinecone Weather Station</h4>
      <p>Put a pinecone outside. Check it each morning: open means dry, closed means damp.</p>
    </div>
    <div class="app tote">
      <div class="tote-bag">${inl(vb('stacked'), stacked('forest', { boost: 0.4 }), 'lk-s', L)}</div>
      <span>Canvas tote · one-ink screen print</span>
    </div>
    <div class="app sticker">
      <div class="sticker-disc">${inl(vb('symbol'), symbolOnly('reversed', { boost: 0.4 }), 'stk', 'Trail-vein leaf sticker')}</div>
      <span>Explorer sticker · 50mm</span>
    </div>
  </div>

  <h3 class="lk-sub">Asset package</h3>
  <div class="table-scroll">
    <table>
      <thead><tr><th>Folder</th><th>Format</th><th>Files</th><th>Use</th></tr></thead>
      <tbody>${pkg}</tbody>
    </table>
  </div>
  <div class="lk-specs">
    <div><b>Clear space</b>Equal to the spark's height (about 1/5 of the symbol) on all sides.</div>
    <div><b>Don't</b>Recolour the leaf honey or clay, straighten the trail, add a circle around the symbol, or reset the name in another font.</div>
    <div><b>Licence</b>Fraunces © The Fraunces Project Authors, SIL Open Font License 1.1. A copy is included as <code>LICENSE-Fraunces-OFL.txt</code>.</div>
  </div>

  <details class="archive">
    <summary>Archived concepts (not in the active system)</summary>
    <div class="archive-row">
      <figure>
        <svg viewBox="0 0 104 104" role="img" aria-label="Archived concept B, hillside badge"><circle cx="52" cy="52" r="48" fill="var(--ve-sage-tint)" stroke="var(--ve-forest)" stroke-width="3"/><path d="M8 70 C30 56 46 64 60 70 S84 74 96 62 A48 48 0 0 1 8 70 Z" fill="var(--ve-forest)"/><path d="M24 66 C34 44 54 54 66 36" stroke="var(--ve-honey)" stroke-width="3.5" stroke-dasharray="1 7" stroke-linecap="round" fill="none"/><use href="#spark" x="62" y="20" width="20" height="20" style="color:var(--ve-honey)"/><circle cx="78" cy="44" r="4" fill="var(--ve-clay)"/></svg>
        <figcaption><b>B · Hillside badge</b>Kept as an alternative. Not used anywhere in the active system.</figcaption>
      </figure>
      <figure>
        <svg viewBox="0 0 104 96" role="img" aria-label="Archived concept C, sprouting monogram"><text x="6" y="78" font-family="Fraunces, Georgia, serif" font-size="78" font-weight="600" fill="var(--ve-forest)">V</text><text x="50" y="78" font-family="Fraunces, Georgia, serif" font-size="78" font-style="italic" font-weight="400" fill="var(--ve-forest)">e</text><use href="#spark" x="86" y="22" width="16" height="16" style="color:var(--ve-honey)"/></svg>
        <figcaption><b>C · Sprouting monogram</b>Not pursued.</figcaption>
      </figure>
    </div>
  </details>
</section>

`;

let html = fs.readFileSync(PAGE, 'utf8');
const a = html.indexOf('<!-- 7. Logo'), z = html.indexOf('<!-- 8. Decisions -->');
if (a < 0 || z < 0) throw new Error('section markers not found');
html = html.slice(0, a) + section + html.slice(z);

const navRe = /<svg[^>]*class="nav-logo"[\s\S]*?<\/svg>/, footRe = /<svg[^>]*class="foot-logo"[\s\S]*?<\/svg>/;
if (!navRe.test(html) || !footRe.test(html)) throw new Error('header/footer logo not found');
html = html.replace(navRe, inl(vb('horizontal'), horizontal('color'), 'nav-logo', 'Village Explorers'))
           .replace(footRe, inl(vb('horizontal'), horizontal('reversed'), 'foot-logo', 'Village Explorers'));
fs.writeFileSync(PAGE, html);
console.log('page updated:', Math.round(html.length / 1024), 'KB');
