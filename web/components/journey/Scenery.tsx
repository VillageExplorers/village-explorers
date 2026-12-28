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
