import styles from "./heroLandscape.module.css";

/*
  The hero's storybook landscape: five layers of rolling hills from the misty
  horizon to the grassy foreground, a winding golden trail, grouped trees,
  wildflowers and grasses.

  One 1440 x 560 drawing, anchored to the bottom of the hero. Each hill
  carries its own trail section, sunlit crest (its glow follows --sunlight)
  and the trees, grasses and flowers that grow on it, so nearer hills hide
  what is behind them. The shared wind moves the plants
  (components/site/heroWind.ts). The paper grain is a tiled image rather than
  a live filter, so swaying trees stay cheap to redraw.
*/

const VB = "0 0 1440 560";
type Depth = "far" | "mid" | "near";

/* ---------- trees, built for the wind ---------- */
/*
  Structure (the wind code relies on it):
  [data-wind-tree] root, anchored at the ground
    [data-trunk]   bends very slightly from its base and carries the canopy
      [data-canopy] sways from where it meets the trunk
        [data-clump] each mass of foliage moves a little on its own
*/
type TreeProps = { x: number; y: number; s?: number; fill: string; depth: Depth; flip?: boolean };
const BARK = "#5b4a3a";

export function Wrap({ x, y, s = 1, depth, h, flip, children }: { x: number; y: number; s?: number; depth: Depth; h: number; flip?: boolean; children: React.ReactNode }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <g data-scene="tree" data-wind-tree data-depth={depth} data-h={Math.round(h * s)}>
        {children}
      </g>
    </g>
  );
}

/** Rounded woodland tree: three soft masses of foliage. */
export function RoundTree({ fill, ...p }: TreeProps) {
  return (
    <Wrap {...p} h={80}>
      <g data-trunk>
        <path d="M-3.6 20C-3 8 -2.6 -4 -2.2 -16H2.2C2.6 -4 3 8 3.6 20Z" fill={BARK} />
        <g data-canopy>
          <g data-clump>
            <path d="M-30 -26C-34 -40 -22 -50 -10 -46C-4 -34 -6 -20 -16 -16C-24 -14 -29 -19 -30 -26Z" fill={fill} />
          </g>
          <g data-clump>
            <path d="M8 -48C22 -52 33 -40 30 -28C28 -18 18 -14 8 -16C0 -20 -2 -40 8 -48Z" fill={fill} />
          </g>
          <g data-clump>
            <path d="M-18 -50C-18 -66 -6 -76 4 -74C16 -72 22 -60 18 -48C12 -40 -12 -38 -18 -50Z" fill={fill} />
            <path d="M4 -70C12 -70 17 -63 16 -56C11 -60 7 -62 2 -62Z" fill="#fff8e6" opacity="0.18" />
          </g>
          <path d="M-26 -22C-18 -16 -4 -14 8 -18C0 -12 -14 -10 -26 -22Z" fill="#1c2e22" opacity="0.16" />
        </g>
      </g>
    </Wrap>
  );
}

/** Pine: three tiers, the top one the most lively. */
export function Pine({ fill, ...p }: TreeProps) {
  return (
    <Wrap {...p} h={78}>
      <g data-trunk>
        <path d="M-2.6 14C-2.2 6 -2 0 -1.8 -6H1.8C2 0 2.2 6 2.6 14Z" fill={BARK} />
        <g data-canopy>
          <g data-clump>
            <path d="M0 -30C9 -22 20 -10 27 2C14 6 -14 6 -27 2C-20 -10 -9 -22 0 -30Z" fill={fill} />
          </g>
          <g data-clump>
            <path d="M0 -50C7 -42 15 -32 21 -20C10 -16 -10 -16 -21 -20C-15 -32 -7 -42 0 -50Z" fill={fill} />
          </g>
          <g data-clump>
            <path d="M0 -70C5 -62 10 -52 15 -40C7 -37 -7 -37 -15 -40C-10 -52 -5 -62 0 -70Z" fill={fill} />
            <path d="M1 -64C4 -58 7 -52 9 -46L3 -46Z" fill="#fff8e6" opacity="0.16" />
          </g>
        </g>
      </g>
    </Wrap>
  );
}

/** Oak: a sturdy forked trunk under a broad, lobed crown. */
export function Oak({ fill, ...p }: TreeProps) {
  return (
    <Wrap {...p} h={96}>
      <g data-trunk>
        <path d="M-6 22C-5 10 -4 0 -3 -12C-8 -20 -16 -26 -22 -30L-19 -33C-12 -29 -6 -24 -1 -18C1 -26 4 -34 10 -40L13 -37C8 -30 6 -22 4 -12C5 0 6 10 7 22Z" fill={BARK} />
        <g data-canopy>
          <g data-clump>
            <path d="M-44 -38C-50 -52 -38 -64 -24 -60C-16 -48 -20 -34 -32 -30C-38 -29 -42 -32 -44 -38Z" fill={fill} />
          </g>
          <g data-clump>
            <path d="M20 -62C36 -66 48 -52 44 -38C40 -30 28 -28 18 -34C12 -42 12 -56 20 -62Z" fill={fill} />
          </g>
          <g data-clump>
            <path d="M-30 -62C-34 -80 -18 -92 -4 -88C6 -76 2 -58 -10 -54C-20 -52 -27 -55 -30 -62Z" fill={fill} />
          </g>
          <g data-clump>
            <path d="M-6 -82C2 -98 22 -98 30 -84C34 -72 26 -60 12 -58C0 -60 -8 -70 -6 -82Z" fill={fill} />
            <path d="M12 -92C20 -92 26 -86 27 -80C21 -84 16 -86 10 -86Z" fill="#fff8e6" opacity="0.18" />
          </g>
          <g data-clump>
            <path d="M-18 -48C-14 -60 4 -64 14 -54C18 -44 10 -34 -2 -34C-12 -36 -18 -40 -18 -48Z" fill={fill} />
          </g>
          <path d="M-40 -34C-28 -28 -10 -30 4 -36C-6 -26 -26 -24 -40 -34Z" fill="#1c2e22" opacity="0.16" />
        </g>
      </g>
    </Wrap>
  );
}

/* ---------- small botanicals ---------- */

/** A tuft of grass; the wind bends it from the root. */
export function Grass({ x, y, s = 1, fill = "#3d5f44" }: { x: number; y: number; s?: number; fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g data-grass>
        <path d="M-6 0C-7 -8 -9 -14 -13 -19C-8 -15 -5 -9 -3 0Z" fill={fill} />
        <path d="M-2 0C-2 -10 -1 -18 1 -25C2 -17 2 -8 2 0Z" fill={fill} />
        <path d="M2 0C4 -8 7 -13 12 -17C8 -12 6 -6 5 0Z" fill={fill} />
      </g>
    </g>
  );
}

/** A small patch of wildflowers in Curious Woodland colours. */
export function Flowers({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const blooms: [number, number, string][] = [
    [-8, -9, "var(--ve-clay)"],
    [-1, -13, "var(--ve-honey)"],
    [6, -8, "#fff8e6"],
    [12, -11, "var(--ve-clay)"],
  ];
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g data-grass>
        {blooms.map(([bx, by], i) => (
          <path key={i} d={`M${bx} 0Q${bx + 1} ${by / 2} ${bx} ${by}`} stroke="#4f6b42" strokeWidth="1.2" fill="none" />
        ))}
        {blooms.map(([bx, by, c], i) => (
          <circle key={i} cx={bx} cy={by} r="2.3" fill={c} />
        ))}
      </g>
    </g>
  );
}

/* ---------- the hills ---------- */

type Hill = {
  key: string;
  depth: number; // 1 = horizon … 5 = foreground
  d: string; // closed silhouette
  crest: string; // the top edge, for the sunlit rim
  top: string; // gradient, top colour
  bottom: string; // gradient, bottom colour
  rim: number; // sunlit rim width
};

const HILLS: Hill[] = [
  {
    key: "h1",
    depth: 1,
    d: "M0 286C70 270 150 252 238 260C318 267 372 286 452 279C548 270 600 238 690 236C780 234 836 262 918 258C1010 253 1060 226 1150 222C1238 218 1300 242 1372 238C1404 236 1424 232 1440 230V560H0Z",
    crest: "M0 286C70 270 150 252 238 260C318 267 372 286 452 279C548 270 600 238 690 236C780 234 836 262 918 258C1010 253 1060 226 1150 222C1238 218 1300 242 1372 238C1404 236 1424 232 1440 230",
    top: "#cbdad6",
    bottom: "#d8e3dc",
    rim: 3,
  },
  {
    key: "h2",
    depth: 2,
    d: "M0 334C60 318 128 296 214 300C306 304 350 330 430 334C520 338 584 312 668 296C742 282 800 290 868 306C946 324 1010 322 1086 304C1170 284 1236 268 1316 276C1376 282 1414 292 1440 298V560H0Z",
    crest: "M0 334C60 318 128 296 214 300C306 304 350 330 430 334C520 338 584 312 668 296C742 282 800 290 868 306C946 324 1010 322 1086 304C1170 284 1236 268 1316 276C1376 282 1414 292 1440 298",
    top: "#b3c7b0",
    bottom: "#c4d3bd",
    rim: 3.5,
  },
  {
    key: "h3",
    depth: 3,
    d: "M0 372C84 352 168 336 262 346C356 356 404 384 492 390C590 396 660 366 744 350C820 336 896 344 966 362C1030 378 1104 380 1182 364C1262 348 1346 330 1440 334V560H0Z",
    crest: "M0 372C84 352 168 336 262 346C356 356 404 384 492 390C590 396 660 366 744 350C820 336 896 344 966 362C1030 378 1104 380 1182 364C1262 348 1346 330 1440 334",
    top: "#a3bd91",
    bottom: "#94ae82",
    rim: 4,
  },
  {
    key: "h4",
    depth: 4,
    d: "M0 430C64 418 130 400 214 402C300 404 352 428 430 440C518 452 586 436 660 418C744 398 818 392 906 404C996 416 1050 436 1130 432C1214 428 1290 404 1370 398C1404 396 1426 398 1440 400V560H0Z",
    crest: "M0 430C64 418 130 400 214 402C300 404 352 428 430 440C518 452 586 436 660 418C744 398 818 392 906 404C996 416 1050 436 1130 432C1214 428 1290 404 1370 398C1404 396 1426 398 1440 400",
    top: "#7f9d6c",
    bottom: "#6e8c5e",
    rim: 4.5,
  },
  {
    key: "h5",
    depth: 5,
    d: "M0 488C88 474 170 462 262 468C350 474 410 494 500 500C600 506 676 488 760 476C846 464 930 466 1012 480C1090 493 1170 494 1250 482C1330 470 1394 466 1440 468V560H0Z",
    crest: "M0 488C88 474 170 462 262 468C350 474 410 494 500 500C600 506 676 488 760 476C846 464 930 466 1012 480C1090 493 1170 494 1250 482C1330 470 1394 466 1440 468",
    top: "#4e7552",
    bottom: "#3a5a41",
    rim: 5,
  },
];

/** The golden trail, in pieces that each sit on their own hill so nearer hills hide it. */
const TRAIL: Record<number, { d: string; w: number; gap: number }[]> = {
  5: [{ d: "M640 560C668 534 712 512 770 498C816 487 850 482 880 478", w: 8, gap: 20 }],
  4: [{ d: "M948 470C980 452 1010 438 1048 428C1078 420 1098 414 1112 408", w: 6, gap: 15 }],
  3: [{ d: "M1150 400C1170 388 1182 378 1196 370C1206 365 1212 362 1220 358", w: 4.4, gap: 11 }],
  2: [{ d: "M1238 318C1246 312 1252 308 1260 304", w: 3, gap: 8 }],
};

function Hill({ hill }: { hill: Hill }) {
  const id = `ve-hill-${hill.key}`;
  return (
    <>
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.45" stopColor={hill.top} />
          <stop offset="1" stopColor={hill.bottom} />
        </linearGradient>
        {/* Slopes that turn away from the sun (upper right) sit in soft shade. */}
        <linearGradient id={`${id}-s`} x1="1" y1="0" x2="0" y2="0.4">
          <stop offset="0" stopColor="#1e3326" stopOpacity="0" />
          <stop offset="1" stopColor="#1e3326" stopOpacity={0.05 + hill.depth * 0.025} />
        </linearGradient>
      </defs>
      <path d={hill.d} fill={`url(#${id}-g)`} />
      <path d={hill.d} fill={`url(#${id}-s)`} />
      {/* Painterly grain, a little stronger close up. */}
      <path d={hill.d} fill="url(#ve-grain)" opacity={0.25 + hill.depth * 0.09} />
      {(TRAIL[hill.depth] || []).map((t, i) => (
        <path key={i} d={t.d} fill="none" stroke="var(--ve-honey)" strokeWidth={t.w} strokeLinecap="round" strokeDasharray={`0 ${t.gap}`} data-scene="trail-dot" />
      ))}
      {/* Sunlit crest: warms with the sunrise. */}
      <path d={hill.crest} fill="none" stroke="#ffe3a0" strokeWidth={hill.rim} strokeLinecap="round" className={styles.rim} style={{ ["--rim" as string]: 0.35 + hill.depth * 0.08 }} />
      {/* Atmospheric perspective: distant hills fade into the sky. */}
      {hill.depth <= 2 && <path d={hill.d} fill="#e6eef0" opacity={hill.depth === 1 ? 0.45 : 0.22} />}
    </>
  );
}

/* ---------- what grows on each hill ---------- */

const FAR_TREE = "#a7bba0";
const LIFE: Record<number, React.ReactNode> = {
  2: (
    <>
      <Pine x={1004} y={300} s={0.42} fill={FAR_TREE} depth="far" />
      <Pine x={1022} y={302} s={0.34} fill={FAR_TREE} depth="far" />
      <RoundTree x={560} y={318} s={0.4} fill={FAR_TREE} depth="far" />
      <Pine x={1300} y={278} s={0.46} fill={FAR_TREE} depth="far" />
      <Pine x={1322} y={280} s={0.36} fill={FAR_TREE} depth="far" />
      <Pine x={180} y={304} s={0.4} fill={FAR_TREE} depth="far" />
    </>
  ),
  3: (
    <>
      <RoundTree x={786} y={346} s={0.72} fill="#88a676" depth="mid" />
      <Pine x={820} y={344} s={0.62} fill="#7d9c6c" depth="mid" />
      <Oak x={1270} y={346} s={0.7} fill="#86a474" depth="mid" />
      <Pine x={1330} y={338} s={0.66} fill="#7d9c6c" depth="mid" />
      <RoundTree x={300} y={352} s={0.6} fill="#88a676" depth="mid" flip />
      <Flowers x={640} y={378} s={0.7} />
    </>
  ),
  4: (
    <>
      <Oak x={560} y={430} s={0.95} fill="var(--ve-sage)" depth="mid" />
      <RoundTree x={612} y={428} s={0.7} fill="#a2bc90" depth="mid" flip />
      <Pine x={1196} y={420} s={1} fill="#6f8f5f" depth="mid" />
      <Pine x={1228} y={416} s={0.78} fill="#7d9c6c" depth="mid" />
      <RoundTree x={1390} y={402} s={0.95} fill="#7f9c70" depth="mid" />
      <Flowers x={880} y={402} s={0.8} />
      <Flowers x={330} y={420} s={0.75} />
    </>
  ),
  5: (
    <>
      <Oak x={1300} y={480} s={1.3} fill="var(--ve-forest)" depth="near" />
      <RoundTree x={1385} y={478} s={0.9} fill="#3f6247" depth="near" />
      <Pine x={70} y={482} s={1.25} fill="var(--ve-forest)" depth="near" />
      <Pine x={112} y={478} s={0.9} fill="#3f6247" depth="near" />
      {[30, 190, 250, 420, 470, 610, 700, 840, 960, 1020, 1240, 1300, 1380].map((x, i) => (
        <Grass key={x} x={x} y={i % 3 === 0 ? 500 : 494 + (i % 4) * 4} s={0.9 + (i % 3) * 0.25} fill={i % 2 ? "#36553d" : "#456b4a"} />
      ))}
      <Flowers x={360} y={498} />
      <Flowers x={900} y={482} s={1.1} />
      <Flowers x={1330} y={478} s={0.9} />
    </>
  ),
};

/* A fine paper grain, rendered once as an image and tiled, so it costs nothing to repaint. */
export const GRAIN =
  "data:image/svg+xml," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' seed='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.24  0 0 0 0 0.2  0 0 0 0 0.12  0 0 0 0.55 -0.12'/></filter><rect width='160' height='160' filter='url(#n)'/></svg>",
  );

export function HeroLandscape() {
  return (
    <div className={styles.landscape} aria-hidden="true">
      <svg className={styles.art} viewBox={VB} preserveAspectRatio="xMidYMax slice" focusable="false">
        <defs>
          <pattern id="ve-grain" width="160" height="160" patternUnits="userSpaceOnUse">
            <image href={GRAIN} width="160" height="160" />
          </pattern>
        </defs>
        {HILLS.map((hill) => (
          <g key={hill.key} data-hill={hill.depth} data-scene={hill.depth <= 2 ? "far" : hill.depth <= 4 ? "mid" : "near"}>
            <Hill hill={hill} />
            {LIFE[hill.depth]}
          </g>
        ))}
      </svg>
      {/* Leaves drifting through the valleys are added here by heroWind.ts. */}
      <div className={styles.leaves} data-wind-leaves data-leaf-class={styles.leaf} />
    </div>
  );
}
