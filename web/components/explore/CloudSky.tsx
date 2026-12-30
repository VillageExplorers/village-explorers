import { CLOUD_INFLATE, cloudWords, type CloudLetter, type CloudWord, type Puff } from "./cloudLetters.data";
import styles from "./cloudSky.module.css";

/*
  The homepage hero's sky: the headline sculpted from cloud, a sunrise and
  drifting atmospheric clouds. Everything is drawn on the server as plain
  SVG and CSS; components/site/heroSkyMotion.ts animates it with GSAP.

  Every cloud is painted twice: a cool "dawn" version and a warm "sunlit"
  version on top. The sunlit layer's opacity follows --sunlight (set on the
  hero by the motion code), so as the sun rises, or a cloud crosses it, the
  sky, the clouds and the lettering warm and cool together. Without script or
  with reduced motion --sunlight stays at 1: the finished, sunlit sky.

  The cloud lettering is reserved for the hero. Every other heading on the
  site keeps the regular Fraunces / Nunito Sans typography. The rest of the
  page borrows the hero's cloud banks and lighting (components/storybook/
  DaySky.tsx), relit for the time of day each section stands for.
*/

const f = (n: number) => +n.toFixed(1);

/* ---------- filters ---------- */

/*
  How a cloud is lit. The source is drawn as a black silhouette with white
  "domes" inside it. The filter turns the domes into a height map, adds a
  soft pillow from the silhouette's edge, lights that surface from the sun's
  side (upper right) and tints it: soft blue-grey in the shade, cream to warm
  white in the light. A faint ambient shadow sits underneath.
*/
export type Light = {
  id: string;
  blur: number; // pillow softness, in drawing units
  height: number; // how domed the surface looks
  shade: [number, number, number];
  mid: [number, number, number];
  light: [number, number, number];
  spec?: number; // sunlit sheen
  shadow: number; // ambient shadow strength
  /** A light that keeps its own direction (not steered by the hero's sun). */
  sun?: { azimuth: number; elevation: number };
  shadowColor?: string;
};
const table = (l: Light, c: 0 | 1 | 2) => `${l.shade[c]} ${l.mid[c]} ${l.light[c]} ${Math.min(1, l.light[c] + 0.02)}`;

export function CloudFilter(l: Light) {
  const aim = l.sun ? { azimuth: l.sun.azimuth, elevation: l.sun.elevation } : { "data-sun-light": true, azimuth: -22, elevation: 48 };
  const sheenAim = l.sun ? { azimuth: l.sun.azimuth, elevation: l.sun.elevation + 6 } : { "data-sun-light": true, "data-sheen": true, azimuth: -22, elevation: 54 };
  return (
    <filter key={l.id} id={l.id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
      <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="domes" />
      <feGaussianBlur in="SourceAlpha" stdDeviation={l.blur} result="pillow" />
      <feGaussianBlur in="domes" stdDeviation={f(l.blur * 0.55)} result="billow" />
      <feComposite in="pillow" in2="billow" operator="arithmetic" k2="0.5" k3="0.62" result="surface" />
      <feDiffuseLighting in="surface" surfaceScale={l.height} diffuseConstant="1.12" lightingColor="#ffffff" result="diffuse">
        <feDistantLight {...aim} />
      </feDiffuseLighting>
      <feComponentTransfer in="diffuse" result="tint">
        <feFuncR type="table" tableValues={table(l, 0)} />
        <feFuncG type="table" tableValues={table(l, 1)} />
        <feFuncB type="table" tableValues={table(l, 2)} />
      </feComponentTransfer>
      <feComposite in="tint" in2="SourceAlpha" operator="in" result="body" />
      {l.spec ? (
        <>
          <feSpecularLighting in="surface" surfaceScale={l.height} specularConstant={l.spec} specularExponent="16" lightingColor="#fff1cf" result="sheen">
            <feDistantLight {...sheenAim} />
          </feSpecularLighting>
          <feComposite in="sheen" in2="SourceAlpha" operator="in" result="sheenIn" />
          <feComposite in="sheenIn" in2="body" operator="arithmetic" k2="0.45" k3="1" result="lit" />
        </>
      ) : (
        <feMerge result="lit">
          <feMergeNode in="body" />
        </feMerge>
      )}
      <feGaussianBlur in="SourceAlpha" stdDeviation={f(l.blur * 1.6)} result="sb" />
      <feOffset in="sb" dy={f(l.blur * 1.2)} result="so" />
      <feFlood floodColor={l.shadowColor ?? "#5d7c95"} floodOpacity={l.shadow} />
      <feComposite in2="so" operator="in" result="shadow" />
      <feMerge>
        <feMergeNode in="shadow" />
        <feMergeNode in="lit" />
      </feMerge>
    </filter>
  );
}

/*
  One palette of light for every cloud, letters included: parchment
  highlights, warm gold where the sun strikes, atmospheric blue in the shade.
  Letters differ only in pillow size, because their puffs are smaller.
*/
const DAWN = { shade: [0.68, 0.77, 0.87], mid: [0.88, 0.9, 0.94], light: [0.97, 0.97, 0.98] } as const;
const SUN = { shade: [0.78, 0.85, 0.92], mid: [0.98, 0.93, 0.86], light: [1, 0.98, 0.92] } as const;
type Tones = Pick<Light, "shade" | "mid" | "light">;
const tones = (t: typeof DAWN | typeof SUN): Tones => ({ shade: [...t.shade], mid: [...t.mid], light: [...t.light] });
const BANK_DAWN: Light = { id: "ve-cb-dawn", blur: 3.2, height: 8, ...tones(DAWN), shadow: 0.1 };
const BANK_SUN: Light = { id: "ve-cb-sun", blur: 3.2, height: 8, ...tones(SUN), spec: 0.32, shadow: 0.08 };
// A deeper edge of shade under the letters, so the words stand clear of the sky.
const EDGE = { shadow: 0.55, shadowColor: "#1f4a66" } as const;
const LETTER_DAWN: Light = { ...BANK_DAWN, ...EDGE, id: "ve-cl-dawn", blur: 2.6, height: 6.5 };
const LETTER_SUN: Light = { ...BANK_SUN, ...EDGE, id: "ve-cl-sun", blur: 2.6, height: 6.5 };

/* ---------- geometry ---------- */

const letterId = (w: number, l: number) => `ve-cl-${w}-${l}`;

/**
 * A cloud's body, drawn the same way for a letter and for a sky cloud:
 * overlapping cumulus puffs as a black silhouette, then a white dome on
 * each puff, nudged toward the light, as the height map the filter lights.
 */
function Puffs({ puffs }: { puffs: Puff[] }) {
  return (
    <>
      <g fill="#000">
        {puffs.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} />
        ))}
      </g>
      <g fill="url(#ve-dome)">
        {puffs.map(([x, y, r], i) => (
          <circle key={i} cx={f(x + r * 0.08)} cy={f(y - r * 0.1)} r={f(r * 0.86)} />
        ))}
      </g>
    </>
  );
}

/**
 * A letter's cloud: its exact Fraunces outline as the core, so the letter
 * stays recognisable, and on it the overlapping cumulus puffs the build
 * script placed along each stroke's spine and billowing past its edges.
 */
function LetterShape({ letter, id }: { letter: CloudLetter; id: string }) {
  return (
    <g id={id}>
      <path d={letter.d} fill="#000" stroke="#000" strokeWidth={CLOUD_INFLATE * 2} strokeLinejoin="round" />
      <Puffs puffs={letter.domes} />
    </g>
  );
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
/**
 * A cumulus heap, drawn at a common scale (100 units tall): a calm flat
 * base, a crown of billows along a domed skyline, and small cauliflower
 * puffs on the biggest billows.
 */
function cumulus(seed: number, w: number): { puffs: Puff[]; base: [number, number, number, number] } {
  const rand = rng(seed);
  const H = 100;
  const puffs: Puff[] = [];
  const n = Math.max(6, Math.round(w / 26));
  const sky = (x: number) => {
    const u = (x - w / 2) / (w / 2);
    return Math.pow(Math.max(0, 1 - u * u), 0.6);
  };
  // The crown.
  for (let i = 0; i < n; i++) {
    const x = w * (0.08 + 0.84 * (i / (n - 1))) + (rand() - 0.5) * (w / n) * 0.4;
    const d = sky(x);
    const r = H * (0.13 + 0.17 * d) * (0.85 + rand() * 0.3);
    const top = H * (0.82 - 0.72 * d * (0.82 + rand() * 0.18));
    puffs.push([f(x), f(top + r), f(r)]);
    // Cauliflower: one or two little puffs on the upper rim of the bigger billows.
    if (r > H * 0.2) {
      const k = 1 + Math.round(rand());
      for (let j = 0; j < k; j++) {
        const a = -Math.PI / 2 + (rand() - 0.5) * 1.6;
        const rr = r * (0.38 + rand() * 0.14);
        puffs.push([f(x + Math.cos(a) * r * 0.78), f(top + r + Math.sin(a) * r * 0.78), f(rr)]);
      }
    }
  }
  // Body fill underneath the crown.
  for (let i = 0; i < Math.round(n * 0.7); i++) {
    const x = w * (0.18 + 0.64 * rand());
    const d = sky(x);
    const r = H * (0.2 + 0.14 * d);
    puffs.push([f(x), f(H * 0.86 - r * 0.9), f(r)]);
  }
  return { puffs, base: [w / 2, H * 0.84, w * 0.4, H * 0.14] };
}

/* Widths in units of a 100-unit-tall cloud; the page sets the size. */
type BankSpec = { id: string; seed: number; w: number };
const BANKS: BankSpec[] = [
  { id: "ve-cb-sunbank", seed: 71, w: 210 },
  { id: "ve-cb-veil", seed: 5, w: 330 },
  { id: "ve-cb-1", seed: 11, w: 270 },
  { id: "ve-cb-2", seed: 23, w: 240 },
  { id: "ve-cb-3", seed: 37, w: 260 },
  { id: "ve-cb-4", seed: 53, w: 250 },
];

function BankShape({ spec }: { spec: BankSpec }) {
  const { puffs, base } = cumulus(spec.seed, spec.w);
  return (
    <g id={spec.id}>
      <ellipse cx={f(base[0])} cy={f(base[1])} rx={f(base[2])} ry={f(base[3])} fill="#000" />
      <ellipse cx={f(base[0])} cy={f(base[1] - base[3] * 0.6)} rx={f(base[2] * 0.95)} ry={f(base[3] * 1.4)} fill="url(#ve-dome)" opacity="0.7" />
      <Puffs puffs={puffs} />
    </g>
  );
}

/** Shared paint and shapes, defined once for every cloud on the page. */
export function CloudPaint() {
  return (
    <svg className={styles.paint} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="ve-dome">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        {[LETTER_DAWN, LETTER_SUN, BANK_DAWN, BANK_SUN].map(CloudFilter)}
        {cloudWords.map((w, wi) => w.letters.map((l, li) => <LetterShape key={`${wi}-${li}`} letter={l} id={letterId(wi, li)} />))}
        {BANKS.map((b) => (
          <BankShape key={b.id} spec={b} />
        ))}
      </defs>
    </svg>
  );
}

/* ---------- rendering ---------- */

/** One cloud drawn twice, dawn underneath and sunlit on top. */
function TwoLight({ href, box, dawn, sun }: { href: string; box: [number, number, number, number]; dawn: string; sun: string }) {
  const [x, y, w, h] = box;
  return (
    <>
      {[dawn, sun].map((filter, i) => (
        <svg key={filter} className={i ? styles.lit : styles.dawn} viewBox={`${x} ${y} ${w} ${h}`} aria-hidden="true" focusable="false">
          <g filter={`url(#${filter})`}>
            {/* Invisible frame: makes the filter cover the whole padded box. */}
            <rect x={x} y={y} width={w} height={h} fill="none" />
            <use href={`#${href}`} />
          </g>
        </svg>
      ))}
    </>
  );
}

const PAD = 18;

function CloudWordView({ word, wi }: { word: CloudWord; wi: number }) {
  const [vx, vy, vw, vh] = word.viewBox;
  const pct = (n: number, of: number) => `${+((n / of) * 100).toFixed(3)}%`;
  return (
    <span className={styles.word} style={{ aspectRatio: `${vw} / ${vh}` }} data-cloud-word>
      {word.letters.map((l, li) => {
        if (!l.box[2]) return null;
        const x0 = f(l.box[0] - PAD), y0 = f(l.box[1] - PAD);
        const w = f(l.box[2] + PAD * 2), h = f(l.box[3] + PAD * 2.3);
        return (
          <span
            key={li}
            className={styles.letter}
            style={{ left: pct(x0 - vx, vw), top: pct(y0 - vy, vh), width: pct(w, vw), height: pct(h, vh) }}
            data-cloud-letter
          >
            <TwoLight href={letterId(wi, li)} box={[x0, y0, w, h]} dawn={LETTER_DAWN.id} sun={LETTER_SUN.id} />
          </span>
        );
      })}
    </span>
  );
}

/**
 * The approved headline, each letter its Fraunces form sculpted from cloud.
 * Screen readers and search engines get the words as plain text.
 */
export function CloudHeadline({ id, text }: { id: string; text: string }) {
  const lines = [1, 2, 3].map((n) => cloudWords.map((w, wi) => ({ w, wi })).filter(({ w }) => w.line === n));
  return (
    <h1 id={id} className={styles.headline} data-cloud-headline>
      <span className="ve-sr-only">{text}</span>
      {lines.map((words, i) => (
        <span key={i} className={styles.line}>
          {words.map(({ w, wi }) => (
            <CloudWordView key={w.text} word={w} wi={wi} />
          ))}
        </span>
      ))}
    </h1>
  );
}

function Bank({ id }: { id: string }) {
  const spec = BANKS.find((b) => b.id === id)!;
  const pad = 34;
  return (
    <div className={styles.bank} style={{ aspectRatio: `${spec.w + pad * 2} / ${100 + pad * 2}` }}>
      <TwoLight href={id} box={[-pad, -pad, f(spec.w + pad * 2), 100 + pad * 2]} dawn={BANK_DAWN.id} sun={BANK_SUN.id} />
    </div>
  );
}

/**
 * Everything behind the content, back to front: the warm wash of sunlight,
 * the sun, the large cloud it rises from, and the drifting atmosphere
 * (including the wisp that sometimes crosses the sun).
 */
export function HeroSky() {
  return (
    <div className={styles.sky} aria-hidden="true">
      <div className={styles.skyWarm} />
      <div className={styles.sunStage} data-sun-stage>
        <div className={styles.sun} data-sun>
          <div className={styles.sunBloom} data-sun-bloom />
          <div className={styles.sunHaze} data-sun-haze />
          <div className={styles.sunCore} data-sun-core />
        </div>
      </div>
      <div className={styles.sunBankWrap} data-depth="mid">
        <div data-sun-bank>
          <Bank id="ve-cb-sunbank" />
        </div>
      </div>
      {(
        [
          ["d1", "ve-cb-1", "far", 0.55],
          ["d2", "ve-cb-2", "far", 0.4],
          ["d3", "ve-cb-3", "mid", 0.8],
          ["d4", "ve-cb-4", "near", 1.1],
        ] as const
      ).map(([cls, id, depth, speed]) => (
        <div key={id} className={`${styles.drift} ${styles[cls]}`} data-depth={depth}>
          <div data-sky-cloud data-speed={speed}>
            <Bank id={id} />
          </div>
        </div>
      ))}
      <div className={`${styles.drift} ${styles.veil}`}>
        <div data-sky-cloud data-veil data-speed="1.7">
          <Bank id="ve-cb-veil" />
        </div>
      </div>
    </div>
  );
}
