/*
  Woodland illustration kit.

  The language: flat layered hills, soft round canopies, and a dotted honey
  trail. The trail borrows the logo's idea (a path that recedes as it climbs)
  without reusing the logo mark itself. Shapes are drawn from the core palette
  and tints only, with no outlines and no gradients, so the same parts can be
  reused on activity cards, learning packets and portal empty states.

  All decorative pieces are aria-hidden.
*/

type HillProps = { fill: string; variant?: 1 | 2 | 3; className?: string };

const hillPaths = {
  1: "M0 56V30C120 6 260 2 400 18C560 36 700 52 860 38C1010 25 1140 6 1280 12C1340 15 1390 22 1440 30V56Z",
  2: "M0 56V22C150 40 300 50 470 34C640 18 760 2 940 10C1120 18 1270 44 1440 26V56Z",
  3: "M0 56V36C180 14 360 8 560 24C760 40 900 46 1080 30C1240 16 1350 14 1440 20V56Z",
} as const;

/** Curved top edge for a section, painted in that section's ground colour. */
export function Hill({ fill, variant = 1, className = "ve-hill" }: HillProps) {
  return (
    <svg className={className} viewBox="0 0 1440 56" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d={hillPaths[variant]} fill={fill} />
    </svg>
  );
}

/** A dotted trail along any path. Dots shrink in the distance when `recede` is set. */
export function Trail({ d, color = "var(--ve-honey)", width = 6, gap = 15 }: { d: string; color?: string; width?: number; gap?: number }) {
  return (
    <path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={`0 ${gap}`}
    />
  );
}

function Tree({ x, y, s = 1, canopy, trunk = "#5b4a3a" }: { x: number; y: number; s?: number; canopy: string; trunk?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g data-scene="tree">
      <rect x="-3" y="-6" width="6" height="26" rx="3" fill={trunk} />
      <path d="M0 -70C22 -70 34 -50 32 -30C40 -22 38 -4 22 0C14 6 -14 6 -22 0C-38 -4 -40 -22 -32 -30C-34 -50 -22 -70 0 -70Z" fill={canopy} />
      </g>
    </g>
  );
}

function Pine({ x, y, s = 1, fill }: { x: number; y: number; s?: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g data-scene="tree">
        <path d="M0 -64L22 -24H12L28 4H-28L-12 -24H-22Z" fill={fill} />
        <rect x="-2.5" y="2" width="5" height="12" rx="2" fill="#5b4a3a" />
      </g>
    </g>
  );
}

function Leaf({ x, y, r = 0, s = 1, fill }: { x: number; y: number; r?: number; s?: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <g data-scene="leaf">
        <path d="M0 0C-9 -10 -9 -26 0 -36C9 -26 9 -10 0 0Z" fill={fill} />
        <path d="M0 -2V-32" stroke="var(--ve-parchment)" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
      </g>
    </g>
  );
}

/** Hero scene: layered hills, a small wood, and a trail climbing into it. */
export function WoodlandScene({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 560 440" aria-hidden="true" focusable="false">
      {/* sky disc */}
      <circle data-scene="sun" cx="420" cy="96" r="54" fill="var(--ve-honey-tint)" />
      {/* far hills */}
      <g data-scene="far">
        <path d="M0 250C80 196 170 184 260 212C340 236 420 190 560 176V440H0Z" fill="var(--ve-sage-tint)" />
        <Pine x={334} y={214} s={0.62} fill="#b9cbaa" />
        <Pine x={366} y={206} s={0.5} fill="#b9cbaa" />
        <Pine x={470} y={186} s={0.58} fill="#b9cbaa" />
      </g>
      {/* middle hill */}
      <g data-scene="mid">
        <path d="M0 312C110 262 230 262 330 290C420 314 490 286 560 268V440H0Z" fill="#c9d8bd" />
        <Tree x={120} y={286} s={0.8} canopy="var(--ve-sage)" />
        <Tree x={176} y={292} s={0.62} canopy="#a9c098" />
        <Pine x={448} y={286} s={0.85} fill="var(--ve-sage)" />
      </g>
      {/* near hill */}
      <g data-scene="near">
        <path d="M0 372C140 334 300 338 420 358C480 368 520 364 560 356V440H0Z" fill="var(--ve-sage)" />
        <Tree x={500} y={360} s={1.05} canopy="var(--ve-forest)" />
        <Pine x={40} y={368} s={1.1} fill="var(--ve-forest)" />
        {/* the trail, receding as it climbs */}
        <g data-scene="trail">
          <Trail d="M110 440C150 400 250 392 270 360C290 328 230 318 250 296" width={7} gap={17} />
          <Trail d="M256 288C268 272 300 268 318 256" width={4.5} gap={12} />
          <Trail d="M326 250C336 244 346 240 356 236" width={3} gap={9} />
        </g>
        {/* fallen leaves */}
        <Leaf x={70} y={420} r={-30} s={0.7} fill="var(--ve-clay)" />
        <Leaf x={330} y={424} r={24} s={0.6} fill="var(--ve-honey)" />
        <Leaf x={420} y={410} r={-12} s={0.55} fill="var(--ve-clay)" />
      </g>
    </svg>
  );
}

/** Small sprig used as a section ornament or list marker. */
export function Sprig({ className, color = "var(--ve-sage)" }: { className?: string; color?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path d="M24 46V12" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
      <Leaf x={24} y={22} r={-48} s={0.55} fill={color} />
      <Leaf x={24} y={30} r={50} s={0.55} fill={color} />
      <Leaf x={24} y={14} r={0} s={0.42} fill={color} />
    </svg>
  );
}

/** Four small vignettes for the philosophy trail, one per idea. */
export function Vignette({ kind }: { kind: "question" | "drawer" | "village" | "ways" }) {
  return (
    <svg viewBox="0 0 120 96" aria-hidden="true" focusable="false">
      <ellipse cx="60" cy="84" rx="50" ry="10" fill="var(--ve-sage)" opacity="0.35" />
      {kind === "question" && (
        <>
          <ellipse cx="44" cy="78" rx="26" ry="7" fill="#9fc0c9" />
          <ellipse cx="44" cy="77" rx="16" ry="3.5" fill="var(--ve-card)" opacity="0.6" />
          <circle cx="86" cy="26" r="14" fill="var(--ve-honey)" />
          <Trail d="M54 68C70 58 74 46 80 40" width={4} gap={10} />
        </>
      )}
      {kind === "drawer" && (
        <>
          <rect x="22" y="48" width="76" height="32" rx="6" fill="var(--ve-clay)" />
          <rect x="50" y="60" width="20" height="6" rx="3" fill="var(--ve-clay-tint)" />
          <rect x="34" y="22" width="8" height="30" rx="3" fill="var(--ve-honey)" transform="rotate(-14 38 37)" />
          <rect x="54" y="18" width="8" height="32" rx="3" fill="var(--ve-sage)" />
          <rect x="74" y="24" width="8" height="28" rx="3" fill="var(--ve-forest)" transform="rotate(12 78 38)" />
        </>
      )}
      {kind === "village" && (
        <>
          <path d="M18 80V54L36 40L54 54V80Z" fill="var(--ve-clay)" />
          <path d="M50 80V48L70 32L90 48V80Z" fill="var(--ve-forest)" />
          <path d="M84 80V58L98 47L112 58V80Z" fill="var(--ve-sage)" />
          <rect x="65" y="62" width="10" height="18" rx="2" fill="var(--ve-honey)" />
        </>
      )}
      {kind === "ways" && (
        <>
          <Trail d="M60 82C60 66 60 56 60 46" width={4} gap={10} />
          <Trail d="M58 46C46 38 34 34 22 24" width={4} gap={10} />
          <Trail d="M62 46C74 38 86 34 98 24" width={4} gap={10} />
          <Trail d="M60 44V12" width={4} gap={10} />
          <Leaf x={22} y={26} r={-50} s={0.5} fill="var(--ve-clay)" />
          <Leaf x={98} y={26} r={50} s={0.5} fill="var(--ve-sage)" />
          <Leaf x={60} y={16} r={0} s={0.5} fill="var(--ve-forest)" />
        </>
      )}
    </svg>
  );
}

/*
  Woodland seams: other ways for a section to rise into the one above, so the
  edge hints at what kind of stop comes next. Painted in the section's ground.
*/
export type SeamKind = "treeline" | "torn" | "stones";

const canopy = Array.from({ length: 16 }, (_, i) => {
  const x = i * 92 + 20;
  const h = [30, 44, 26, 50, 36, 22, 46, 32][i % 8];
  return `L${x} 64 C${x} ${64 - h}, ${x + 72} ${64 - h}, ${x + 72} 64`;
}).join(" ");
const torn = Array.from({ length: 48 }, (_, i) => `L${i * 30 + 15} ${30 + ((i * 37) % 13) - 6}`).join(" ");

export function Seam({ kind, fill }: { kind: SeamKind; fill: string }) {
  return (
    <svg className={`ve-hill ve-seam ve-seam--${kind}`} viewBox="0 0 1440 64" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {kind === "treeline" && <path d={`M0 64 ${canopy} L1440 64Z`} fill={fill} />}
      {kind === "torn" && (
        <>
          <path d={`M0 64V30 ${torn} L1440 30V64Z`} fill={fill} />
          <path d={`M0 30 ${torn} L1440 30`} transform="translate(0 1.5)" fill="none" stroke="rgb(48 77 59 / 0.16)" strokeWidth="1.5" />
        </>
      )}
      {kind === "stones" && (
        <>
          <path d="M0 64V40C300 18 700 54 1440 26V64Z" fill={fill} />
          {[180, 380, 590, 800, 1010, 1220].map((x, i) => (
            <ellipse key={x} cx={x} cy={i % 2 ? 46 : 40} rx="34" ry="9" fill="rgb(48 77 59 / 0.12)" />
          ))}
        </>
      )}
    </svg>
  );
}
