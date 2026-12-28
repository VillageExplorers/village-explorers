import type { ReactNode } from "react";
/* Small places to arrive at, drawn in the hero's flat, sunlit style. Each stands on y = 0. */

export function Cottage({ x, y, s = 1, roof = "var(--ve-clay)", flip }: { x: number; y: number; s?: number; roof?: string; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <ellipse cx="-4" cy="1" rx="38" ry="5" fill="#1e3326" opacity="0.18" />
      <path d="M12 -44V-60H20V-38Z" fill="#a5644c" />
      <path d="M-26 0V-28L0 -50L26 -28V0Z" fill="#fff6e2" />
      <path d="M-26 0V-28L-10 -42V0Z" fill="#d9c9a4" opacity="0.55" />
      <path d="M-33 -23L0 -53L33 -23L28 -18L0 -43L-28 -18Z" fill={roof} />
      <path d="M-6 0V-17Q0 -23 6 -17V0Z" fill="#7d5a37" />
      <rect x="12" y="-20" width="9" height="9" rx="1.5" fill="#f4c95a" />
      <rect x="-21" y="-20" width="9" height="9" rx="1.5" fill="#f4c95a" />
    </g>
  );
}

export function Tent({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="-2" cy="1" rx="42" ry="5" fill="#1e3326" opacity="0.18" />
      <path d="M0 -52L38 0H-38Z" fill="#fff6e2" />
      <path d="M0 -52L-14 0H-38ZM0 -52L38 0H25Z" fill="var(--ve-clay)" />
      <path d="M0 -40L11 0H-11Z" fill="#7a4a38" />
      <path d="M0 -52V-66" stroke="#7d5a37" strokeWidth="2.4" />
      <path d="M0 -66L17 -61L0 -56Z" fill="var(--ve-honey)" />
    </g>
  );
}

/** A table outdoors, under a string of lights. */
export function Picnic({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="1" rx="56" ry="6" fill="#1e3326" opacity="0.16" />
      <path d="M-56 0V-62M56 0V-62" stroke="#7d5a37" strokeWidth="3" strokeLinecap="round" />
      <path d="M-56 -60Q0 -36 56 -60" stroke="#7d5a37" strokeWidth="1.4" fill="none" />
      {[-38, -19, 0, 19, 38].map((lx) => (
        <circle key={lx} cx={lx} cy={-47 - (lx * lx) / 230} r="3.4" fill="#f9d673" />
      ))}
      <path d="M-26 0L-20 -22M26 0L20 -22" stroke="#6c4c2e" strokeWidth="4" strokeLinecap="round" />
      <rect x="-36" y="-27" width="72" height="6" rx="2" fill="#8f6a44" />
      <path d="M-22 -27H22L18 -15L9 -21L0 -14L-9 -21L-18 -15Z" fill="#fff6e2" />
      <rect x="-44" y="-12" width="22" height="4" rx="2" fill="#7d5a37" />
      <rect x="22" y="-12" width="22" height="4" rx="2" fill="#7d5a37" />
    </g>
  );
}

export function Fence({ x, y, posts = 5, s = 1 }: { x: number; y: number; posts?: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke="#8f6a44" strokeWidth="3.4" strokeLinecap="round" fill="none">
      {Array.from({ length: posts }, (_, i) => (
        <path key={i} d={`M${i * 26} ${i % 2}V-20`} />
      ))}
      <path d={`M-6 -14H${(posts - 1) * 26 + 6}M-6 -7H${(posts - 1) * 26 + 6}`} strokeWidth="2.4" />
    </g>
  );
}

/** Raised beds with a morning's growth in them. */
function Garden() {
  return (
    <>
      <ellipse cx="0" cy="1" rx="50" ry="6" fill="#1e3326" opacity="0.16" />
      {[-24, 24].map((x, k) => (
        <g key={x} transform={`translate(${x} 0)`}>
          {[-13, 0, 13].map((sx, i) => (
            <g key={sx} transform={`translate(${sx} -14) scale(${0.8 + ((i + k) % 3) * 0.28})`}>
              <path d="M0 0V-16" stroke="#4f6b42" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M0 -12C-9 -12 -12 -18 -12 -24C-5 -24 0 -19 0 -12ZM0 -14C8 -14 11 -20 11 -27C4 -27 0 -21 0 -14Z" fill={(i + k) % 2 ? "#7fa765" : "#5f8a50"} />
            </g>
          ))}
          <path d="M-21 -15H21V0H-21Z" fill="#8f6a44" />
          <path d="M-21 -8H21M-21 -15H21" stroke="#6c4c2e" strokeWidth="1.8" />
        </g>
      ))}
    </>
  );
}

/** A noticeboard under a little roof, with the week pinned to it. */
function Noticeboard() {
  return (
    <>
      <ellipse cx="0" cy="1" rx="42" ry="5" fill="#1e3326" opacity="0.16" />
      <path d="M-30 0V-58M30 0V-58" stroke="#7d5a37" strokeWidth="5" strokeLinecap="round" />
      <rect x="-36" y="-56" width="72" height="40" rx="3" fill="#a3825c" />
      {[[-28, -50, "#fffdf6"], [-9, -51, "#f3d98f"], [10, -49, "#fffdf6"], [-24, -34, "#e9b7a2"], [-3, -33, "#fffdf6"], [15, -33, "#c5d6b4"]].map(([x, y, c]) => (
        <rect key={`${x}${y}`} x={x} y={y} width="14" height="13" rx="1" fill={c as string} />
      ))}
      <path d="M-44 -56L0 -74L44 -56L40 -51L0 -66L-40 -51Z" fill="var(--ve-clay)" />
    </>
  );
}

/** An open garden gate in a stretch of fence. */
function Gate() {
  return (
    <>
      <ellipse cx="0" cy="1" rx="52" ry="5" fill="#1e3326" opacity="0.14" />
      <path d="M-26 0V-50Q0 -76 26 -50V0" stroke="#7d5a37" strokeWidth="5" strokeLinecap="round" fill="none" />
      {[[-24, -54], [-13, -62], [0, -65], [13, -62], [24, -54], [-27, -40], [27, -38]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 ? 6 : 7.5} fill={i % 3 ? "#7fa765" : "var(--ve-clay)"} />
      ))}
      <path d="M-26 -4L-10 -9V-37L-26 -34Z" fill="#fff6e2" stroke="#b99a69" strokeWidth="1.6" />
      <path d="M-52 0V-26M-39 0V-26M39 0V-26M52 0V-26M-56 -20H-28M-56 -10H-28M28 -20H56M28 -10H56" stroke="#8f6a44" strokeWidth="3.4" strokeLinecap="round" />
    </>
  );
}

function Tree() {
  return (
    <>
      <ellipse cx="0" cy="1" rx="40" ry="5" fill="#1e3326" opacity="0.16" />
      <path d="M-5 0C-3 -14 -3 -24 -3 -40H4C4 -24 4 -14 7 0Z" fill="#6b4e35" />
      <path d="M-34 -48C-38 -66 -24 -74 -14 -72C-10 -88 14 -90 18 -74C32 -76 40 -60 32 -48C24 -38 -26 -38 -34 -48Z" fill="#7fa56a" />
      <path d="M6 -82C16 -82 20 -75 19 -68C13 -72 9 -74 3 -74Z" fill="#fff8e6" opacity="0.25" />
      {/* a swing */}
      <path d="M17 -46V-14M29 -46V-14" stroke="#6b4e35" strokeWidth="1.6" />
      <rect x="14" y="-15" width="18" height="4" rx="1.5" fill="var(--ve-clay)" />
    </>
  );
}

/** Where each side road leads: a small place beside the section it belongs to. */
export const PLACES: Record<string, ReactNode> = {
  "sample-activity": <Tent x={0} y={0} />,
  philosophy: <Tree />,
  week: <Noticeboard />,
  table: <Picnic x={0} y={0} s={0.9} />,
  "how-it-works": <Garden />,
  inside: <Cottage x={0} y={0} s={1.25} />,
  founders: (
    <>
      <Cottage x={-24} y={0} s={1.05} />
      <Cottage x={28} y={3} s={0.85} roof="#8f6a44" flip />
    </>
  ),
  memberships: <Gate />,
};
