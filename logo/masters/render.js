// Renders the manifest with headless Chrome: verification pairs, PNG masters, print PDFs, favicon PNGs.
// usage: node render.js <tmpDir> [verify|png|pdf|favicon|all]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const LOGO = path.resolve(__dirname, '..');
const TMP = path.resolve(process.argv[2]);
const MODE = process.argv[3] || 'all';
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const M = JSON.parse(fs.readFileSync(path.join(__dirname, 'render-manifest.json'), 'utf8'));
fs.mkdirSync(TMP, { recursive: true });
const PROFILE = path.join(TMP, 'profile');
let n = 0;

function chrome(args, html) {
  const f = path.join(TMP, `job-${n++}.html`);
  fs.writeFileSync(f, html);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--force-device-scale-factor=1',
    `--user-data-dir=${PROFILE}`, '--virtual-time-budget=6000', ...args, 'file:///' + f.replace(/\\/g, '/')], { stdio: 'ignore', timeout: 60000 });
}
const inlineSvg = (rel, w, h, unit = 'px') => fs.readFileSync(path.join(LOGO, rel), 'utf8')
  .replace(/ width="[^"]+" height="[^"]+"/, ` width="${w}${unit}" height="${h}${unit}"`).replace('<svg ', '<svg style="display:block" ');

function shot(rel, w, h, out, bg) {
  const W = Math.ceil(w), H = Math.ceil(h);
  chrome([`--window-size=${Math.max(W, 500)},${Math.max(H, 500)}`, `--default-background-color=${bg || '00000000'}`, `--screenshot=${out}`],
    `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:${bg ? '#' + bg.slice(0, 6) : 'transparent'}}</style>${inlineSvg(rel, W, H)}`);
  return { out, W, H };
}

const crops = []; // python step crops each screenshot to W x H
if (MODE === 'verify' || MODE === 'all') {
  for (const v of M.verify) {
    const [w, h] = v.layout === 'horizontal' ? [302, 64] : [170, 160];
    const s = 8, bg = v.scheme === 'reversed' ? '304D3BFF' : 'FFFFFFFF';
    crops.push({ kind: 'verify', pair: v.layout + '-' + v.scheme,
      live: shot(v.live, w * s, h * s, path.join(TMP, `verify-${v.layout}-${v.scheme}-live.png`), bg),
      outlined: shot(v.outlined, w * s, h * s, path.join(TMP, `verify-${v.layout}-${v.scheme}-outlined.png`), bg) });
  }
}
if (MODE === 'png' || MODE === 'all') {
  for (const p of M.png) {
    const max = Math.max(...p.widths), k = max / p.w;
    crops.push({ kind: 'png', src: shot(p.svg, p.w * k, p.h * k, path.join(TMP, path.basename(p.out) + '-src.png')), widths: p.widths, out: path.join(LOGO, p.out), ratio: p.h / p.w });
  }
}
if (MODE === 'favicon' || MODE === 'all') {
  for (const f of M.favicon) crops.push({ kind: 'favicon', n: f.n, src: shot(f.svg, f.n, f.n, path.join(TMP, `fav-${f.n}.png`)), out: path.join(LOGO, f.out) });
}
if (MODE === 'pdf' || MODE === 'all') {
  for (const p of M.pdf) {
    const wmm = p.mm, hmm = +(p.mm * p.h / p.w).toFixed(2);
    // White artwork is placed on a transparent page; a printer overprint/ink setup decides the substrate.
    chrome([`--print-to-pdf=${path.join(LOGO, p.out)}`, '--no-pdf-header-footer', '--generate-pdf-document-outline'],
      `<!doctype html><meta charset="utf-8"><style>@page{size:${wmm}mm ${hmm}mm;margin:0}html,body{margin:0}</style>${inlineSvg(p.svg, wmm, hmm, 'mm')}`);
  }
}
fs.writeFileSync(path.join(TMP, 'crops.json'), JSON.stringify(crops, null, 1));
console.log('chrome jobs', n, 'using', path.basename(CHROME));
