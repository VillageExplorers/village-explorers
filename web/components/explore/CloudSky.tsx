import { cloudWords, type CloudWord, type Puff } from "./cloudLetters.data";
import styles from "./cloudSky.module.css";

/*
  The homepage hero's sky: the headline sculpted from cloud, a golden sun
  and drifting atmospheric clouds. Everything here is drawn on the server as
  plain SVG; components/site/PageMotion.tsx animates the three layers
  independently with GSAP (letters, atmosphere, sunlight). Without script, or
  with reduced motion, the finished sky simply shows.

  Reserved for the hero. Every other heading on the site keeps the regular
  Fraunces / Nunito Sans typography.
*/

/* Shared paint, defined once for every cloud on the page. */
export function CloudPaint() {
  return (
    <svg className={styles.paint} aria-hidden="true" focusable="false">
      <defs>
        {/*
          Cloud volume. The puffs arrive as one flat shape; this filter
          roughens the edges with fractal noise so they billow, lights the
          shape from the sun's side (upper right) so every bump gets volume,
          tints the shade a cool lilac blue and lays a soft sky shadow under it.
          Units are the drawing's own, so it scales with the headline.
        */}
        {/* Each puff is a dome: opaque in the middle, thinner at the edge. */}
        <radialGradient id="ve-dome">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.82" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.3" />
        </radialGradient>
        <filter id="ve-cloud" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="3" result="noise" />
          <feDisplacementMap in="SourceAlpha" in2="noise" scale="2.5" xChannelSelector="R" yChannelSelector="G" result="domes" />
          <feComponentTransfer in="domes" result="shape">
            <feFuncA type="linear" slope="8" intercept="-1" />
          </feComponentTransfer>
          <feGaussianBlur in="domes" stdDeviation="1.5" result="bump" />
          <feDiffuseLighting in="bump" surfaceScale="9" diffuseConstant="1.25" lightingColor="#ffffff" result="light">
            <feDistantLight azimuth="-55" elevation="42" />
          </feDiffuseLighting>
          <feComponentTransfer in="light" result="tint">
            <feFuncR type="table" tableValues="0.64 0.84 0.96 1 1 1" />
            <feFuncG type="table" tableValues="0.65 0.82 0.93 0.98 1 1" />
            <feFuncB type="table" tableValues="0.8 0.88 0.92 0.94 0.96 0.97" />
          </feComponentTransfer>
          <feComposite in="tint" in2="shape" operator="in" result="lit" />
          <feGaussianBlur in="shape" stdDeviation="4" result="sb" />
          <feOffset in="sb" dx="-1.5" dy="5" result="so" />
          <feFlood floodColor="#3f6585" floodOpacity="0.34" />
          <feComposite in2="so" operator="in" result="shadow" />
          <feMerge>
            <feMergeNode in="shadow" />
            <feMergeNode in="lit" />
          </feMerge>
        </filter>
        {/* Softer, warmer and further away: the sky's own clouds. */}
        <filter id="ve-cloud-soft" x="-20%" y="-40%" width="140%" height="190%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="8" result="noise" />
          <feDisplacementMap in="SourceAlpha" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" result="domes" />
          <feComponentTransfer in="domes" result="hard">
            <feFuncA type="linear" slope="6" intercept="-0.8" />
          </feComponentTransfer>
          <feGaussianBlur in="hard" stdDeviation="0.8" result="shape" />
          <feGaussianBlur in="domes" stdDeviation="2" result="bump" />
          <feDiffuseLighting in="bump" surfaceScale="10" diffuseConstant="1.2" lightingColor="#ffffff" result="light">
            <feDistantLight azimuth="-55" elevation="45" />
          </feDiffuseLighting>
          <feComponentTransfer in="light" result="tint">
            <feFuncR type="table" tableValues="0.72 0.9 1 1 1" />
            <feFuncG type="table" tableValues="0.72 0.85 0.94 0.98 1" />
            <feFuncB type="table" tableValues="0.84 0.86 0.88 0.91 0.94" />
          </feComponentTransfer>
          <feComposite in="tint" in2="shape" operator="in" />
        </filter>
        <radialGradient id="ve-sun-core" cx="0.42" cy="0.38" r="0.62">
          <stop offset="0" stopColor="#fffbe8" />
          <stop offset="0.35" stopColor="#ffe9a3" />
          <stop offset="0.75" stopColor="#f3cf6c" />
          <stop offset="1" stopColor="#e7b04f" />
        </radialGradient>
        <radialGradient id="ve-sun-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff2c2" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#f8dc8a" stopOpacity="0.55" />
          <stop offset="0.7" stopColor="#eac66b" stopOpacity="0.18" />
          <stop offset="1" stopColor="#eac66b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ve-ray" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff4cc" stopOpacity="0.9" />
          <stop offset="1" stopColor="#eac66b" stopOpacity="0" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const f = (n: number) => +n.toFixed(1);

/** One cloud mass: its puffs as a single shape, given volume by a filter. */
function Puffs({ puffs }: { puffs: Puff[] }) {
  return (
    <>
      {puffs.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} />
      ))}
    </>
  );
}

/* Room around each letter for the billowing edge and the soft shadow below it. */
const PAD = 16;

/**
 * A word is a row of letters, and each letter is its own small SVG. The
 * cloud filter is drawn once per letter; GSAP then moves the letters as
 * whole layers, so the browser never has to repaint the clouds while they
 * float.
 */
function CloudWordView({ word }: { word: CloudWord }) {
  const [vx, vy, vw, vh] = word.viewBox;
  const pct = (n: number, of: number) => `${+((n / of) * 100).toFixed(3)}%`;
  return (
    <span className={styles.word} style={{ aspectRatio: `${vw} / ${vh}` }} data-cloud-word>
      {word.letters.map((l, i) => {
        if (!l.puffs.length) return null;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const [x, y, r] of l.puffs) {
          x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r);
        }
        x0 = f(x0 - PAD); y0 = f(y0 - PAD); x1 = f(x1 + PAD); y1 = f(y1 + PAD * 1.4);
        const w = f(x1 - x0), h = f(y1 - y0);
        return (
          <svg
            key={i}
            className={styles.letter}
            viewBox={`${x0} ${y0} ${w} ${h}`}
            style={{ left: pct(x0 - vx, vw), top: pct(y0 - vy, vh), width: pct(w, vw), height: pct(h, vh) }}
            aria-hidden="true"
            focusable="false"
            data-cloud-letter
          >
            <g filter="url(#ve-cloud)" fill="url(#ve-dome)">
              {/* Invisible frame: makes the filter cover the whole padded letter. */}
              <rect x={x0} y={y0} width={w} height={h} fill="none" stroke="none" opacity="0" />
              <Puffs puffs={l.puffs} />
            </g>
          </svg>
        );
      })}
    </span>
  );
}

/**
 * The approved headline, each letter a Fraunces silhouette built from cloud.
 * Screen readers and search engines get the words as plain text.
 */
export function CloudHeadline({ id, text }: { id: string; text: string }) {
  const lines = [1, 2, 3].map((n) => cloudWords.filter((w) => w.line === n));
  return (
    <h1 id={id} className={styles.headline} data-cloud-headline>
      <span className="ve-sr-only">{text}</span>
      {lines.map((words, i) => (
        <span key={i} className={styles.line} data-italic={words[0]?.italic || undefined}>
          {words.map((w) => (
            <CloudWordView key={w.text} word={w} />
          ))}
        </span>
      ))}
    </h1>
  );
}

/* ---------- atmospheric clouds ---------- */

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

/** A cumulus heap: a calm base and a billowing dome of big, overlapping puffs. */
function cumulus(seed: number, w: number, h: number): Puff[] {
  const rand = rng(seed);
  const puffs: Puff[] = [];
  const n = Math.max(7, Math.round(w / 22));
  for (let i = 0; i < n; i++) {
    const x = w * (0.08 + 0.84 * (i / (n - 1))) + (rand() - 0.5) * (w / n);
    const dome = Math.pow(Math.max(0, 1 - ((x - w / 2) / (w / 2)) ** 2), 0.7);
    const r = h * (0.22 + 0.34 * dome) * (0.85 + rand() * 0.3);
    puffs.push([f(x), f(h - r * (0.9 + dome * 0.5)), f(r)]);
  }
  // A second, smaller tier of billows on top of the dome.
  for (let i = 0; i < Math.round(n / 2.5); i++) {
    const x = w * (0.25 + 0.5 * rand());
    const r = h * (0.16 + rand() * 0.14);
    puffs.push([f(x), f(h * (0.2 + rand() * 0.25)), f(r)]);
  }
  // Flat underside.
  puffs.push([f(w * 0.3), f(h * 0.8), f(h * 0.24)], [f(w * 0.55), f(h * 0.82), f(h * 0.22)], [f(w * 0.75), f(h * 0.8), f(h * 0.22)]);
  return puffs;
}

type Bank = { seed: number; w: number; h: number };
function Bank({ seed, w, h }: Bank) {
  const puffs = cumulus(seed, w, h);
  const pad = h * 0.4;
  return (
    <svg viewBox={`${-pad} ${-pad} ${w + pad * 2} ${h + pad * 1.6}`} aria-hidden="true" focusable="false">
      <g filter="url(#ve-cloud-soft)" fill="url(#ve-dome)">
        <Puffs puffs={puffs} />
      </g>
    </svg>
  );
}

/** Soft clouds drifting across the sky, at three depths. */
export function SkyClouds() {
  return (
    <div className={styles.atmosphere} aria-hidden="true">
      <div className={`${styles.drift} ${styles.d1}`} data-sky-cloud data-depth="far">
        <Bank seed={11} w={220} h={46} />
      </div>
      <div className={`${styles.drift} ${styles.d2}`} data-sky-cloud data-depth="far">
        <Bank seed={23} w={150} h={34} />
      </div>
      <div className={`${styles.drift} ${styles.d3}`} data-sky-cloud data-depth="mid">
        <Bank seed={37} w={260} h={58} />
      </div>
      <div className={`${styles.drift} ${styles.d4}`} data-sky-cloud data-depth="near">
        <Bank seed={53} w={180} h={40} />
      </div>
    </div>
  );
}

/** The golden sun, tucked behind its own cloud bank so it can rise out of it. */
export function SkySun() {
  const rays = Array.from({ length: 18 }, (_, i) => i * 20);
  return (
    <div className={styles.sunWrap} aria-hidden="true">
      <svg className={styles.sun} viewBox="-200 -200 400 400" focusable="false" data-sun>
        <circle r="196" fill="url(#ve-sun-glow)" data-sun-glow />
        <g data-sun-rays>
          {rays.map((a, i) => (
            <path
              key={a}
              d={i % 2 ? "M-5 -88 L0 -172 L5 -88 Z" : "M-8 -90 L0 -196 L8 -90 Z"}
              fill="url(#ve-ray)"
              transform={`rotate(${a})`}
            />
          ))}
        </g>
        <circle r="74" fill="url(#ve-sun-core)" data-sun-disc />
        <circle r="74" fill="none" stroke="#fff6d6" strokeOpacity="0.55" strokeWidth="3" />
      </svg>
      <div className={styles.sunBank} data-sun-bank>
        <Bank seed={71} w={300} h={110} />
      </div>
    </div>
  );
}
