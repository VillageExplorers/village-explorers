import styles from "./signpost.module.css";

/*
  One wooden signpost standing in the meadow, with three hand-cut boards
  pointing the way into the page. Each board is its own link: hover or focus
  it and it rocks gently on its nail, its lettering brightens and a leaf or
  two peeks out from behind it. The other boards stay still.
*/
const boards = [
  { href: "#week", label: "See a week", dir: "left" },
  { href: "#table", label: "Pull up a chair", dir: "right" },
  { href: "#inside", label: "Peek inside", dir: "left" },
] as const;

function Arrow({ dir }: { dir: "left" | "right" }) {
  return (
    <svg className={styles.arrow} viewBox="0 0 16 12" aria-hidden="true" focusable="false">
      <path d={dir === "left" ? "M15 6H2M6.5 1.5 2 6l4.5 4.5" : "M1 6h13M9.5 1.5 14 6l-4.5 4.5"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PeekLeaves() {
  return (
    <span className={styles.peek} aria-hidden="true">
      <svg viewBox="-10 -38 20 40" className={styles.peekA}>
        <path d="M0 0C-9 -10 -9 -26 0 -36C9 -26 9 -10 0 0Z" fill="var(--ve-sage)" />
        <path d="M0 -2V-32" stroke="#f7f3e8" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
      </svg>
      <svg viewBox="-10 -38 20 40" className={styles.peekB}>
        <path d="M0 0C-9 -10 -9 -26 0 -36C9 -26 9 -10 0 0Z" fill="var(--ve-honey)" />
        <path d="M0 -2V-32" stroke="#f7f3e8" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
      </svg>
    </span>
  );
}

/** The post, its little knoll and the botanicals around its foot. */
function Post() {
  return (
    <svg className={styles.post} viewBox="0 0 360 330" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ve-post-wood" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6a4d31" />
          <stop offset="0.45" stopColor="#8a6644" />
          <stop offset="1" stopColor="#5e4329" />
        </linearGradient>
        <radialGradient id="ve-knoll" cx="0.5" cy="0.2" r="0.8">
          <stop offset="0" stopColor="#5d8660" />
          <stop offset="1" stopColor="#3f6247" />
        </radialGradient>
      </defs>
      {/* post, leaning a touch */}
      <g transform="rotate(-1.5 172 300)">
        <path d="M160 300V22C160 14 166 8 172 8C178 8 184 14 184 22V300Z" fill="url(#ve-post-wood)" />
        <path d="M166 40C165 90 167 150 166 210C165 250 167 280 166 300M177 30C178 80 176 140 178 200C179 240 177 270 178 300" stroke="#4e3824" strokeWidth="1.1" fill="none" opacity="0.5" />
        <path d="M171 120C169 116 169 112 172 110C175 112 175 117 171 120Z" fill="#4e3824" opacity="0.55" />
        <path d="M158 22C158 12 165 4 172 4C179 4 186 12 186 22L172 16Z" fill="#7a5a3a" />
      </g>
      {/* knoll that anchors it */}
      <path d="M70 318C100 292 140 284 172 286C206 288 246 296 286 318Z" fill="url(#ve-knoll)" />
      <path d="M96 304C120 294 146 290 172 290C198 290 224 294 252 304" stroke="#ffe3a0" strokeOpacity="0.35" strokeWidth="2" fill="none" />
      {/* grasses */}
      {[
        [120, 300, 1],
        [150, 292, 1.2],
        [196, 292, 1.1],
        [232, 300, 0.9],
        [258, 310, 0.8],
      ].map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`} className={styles.tuft}>
          <path d="M-6 0C-7 -8 -9 -14 -13 -19C-8 -15 -5 -9 -3 0ZM-2 0C-2 -10 -1 -18 1 -25C2 -17 2 -8 2 0ZM2 0C4 -8 7 -13 12 -17C8 -12 6 -6 5 0Z" fill={i % 2 ? "#36553d" : "#4a7350"} />
        </g>
      ))}
      {/* fallen leaves */}
      <path d="M212 308C206 300 208 292 216 288C220 296 218 304 212 308Z" fill="var(--ve-clay)" />
      <path d="M128 312C124 304 128 298 135 296C137 303 134 309 128 312Z" fill="var(--ve-honey)" />
      {/* a tiny wildflower */}
      <path d="M140 300Q142 286 139 276" stroke="#4f6b42" strokeWidth="1.6" fill="none" />
      <path d="M141 286Q146 283 148 286Q145 289 141 286Z" fill="#5d8660" />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="139" cy="270.5" rx="2.6" ry="4.4" fill="#fff8e6" transform={`rotate(${a} 139 275)`} />
      ))}
      <circle cx="139" cy="275" r="2.4" fill="var(--ve-honey)" />
    </svg>
  );
}

export function Signpost({ className = "" }: { className?: string }) {
  return (
    <nav className={`${styles.signpost} ${className}`} aria-label="Start exploring" data-signpost>
      <Post />
      <ul>
        {boards.map((b, i) => (
          <li key={b.href} className={`${styles.board} ${styles[`b${i + 1}`]}`} data-dir={b.dir}>
            <a href={b.href}>
              <PeekLeaves />
              <span className={styles.plank} aria-hidden="true" />
              {b.dir === "left" && <Arrow dir="left" />}
              <span className={styles.label}>{b.label}</span>
              {b.dir === "right" && <Arrow dir="right" />}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
