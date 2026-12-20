import type { Age, Interest, Minutes, Way } from "@/content/explore";

/*
  Small storybook illustrations shared across the public site. One hand:
  flat palette fills, no outlines, a darker shade on the lower-left and a
  pale highlight on the upper-right (the hero's sun is up and to the right).
  All decorative: callers give them aria-hidden context and real text labels.
*/

const C = {
  forest: "#304d3b",
  deep: "#24392c",
  sage: "#91ad80",
  sageInk: "#4f6b42",
  sageLt: "#b9cdaa",
  honey: "#eac66b",
  honeyInk: "#b8902f",
  clay: "#d58b70",
  clayInk: "#9a4e35",
  parch: "#f7f3e8",
  wood: "#8f6a44",
  woodLo: "#6c4c2e",
  hi: "#fff8e6",
};

type SvgProps = { className?: string; size?: number };
const box = (p: SvgProps, vb = "0 0 48 48") => ({
  className: p.className,
  width: p.size,
  height: p.size,
  viewBox: vb,
  "aria-hidden": true as const,
  focusable: false as const,
});

/* ---------- age: sprout, sapling, young tree ---------- */
export function AgePlant({ age, ...p }: { age: Age } & SvgProps) {
  return (
    <svg {...box(p)}>
      <ellipse cx="24" cy="43" rx="13" ry="3" fill={C.woodLo} opacity="0.35" />
      {age === "0-6m" ? (
        <>
          <ellipse cx="24" cy="40" rx="7" ry="4" fill={C.wood} />
          <ellipse cx="22.5" cy="39" rx="3" ry="1.4" fill={C.hi} opacity="0.5" />
          <path d="M24 38 C24 34 25 31 27 29" stroke={C.sageInk} strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M27 29 C31 29 33 26 33 23 C29 23 27 26 27 29Z" fill={C.sage} />
        </>
      ) : age === "6-12m" ? (
        <>
          <path d="M24 42 C24 38 24 35 24 32" stroke={C.sageInk} strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M24 34 C20 34 17 31 17 27 C21 27 24 30 24 34Z" fill={C.sage} />
          <path d="M24 34 C20 34 17 31 17 27 C19 30 21 32 24 34Z" fill={C.sageInk} opacity="0.55" />
          <path d="M24 33 C28 33 31 30 31 26 C27 26 24 29 24 33Z" fill={C.sage} />
        </>
      ) : age === "1-2" ? (
        <>
          <path d="M24 42 C24 36 24 33 24 30" stroke={C.sageInk} strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M24 32 C18 32 14 28 14 23 C20 23 24 26 24 32Z" fill={C.sage} />
          <path d="M24 32 C18 32 14 28 14 23 C17 26 20 29 24 32Z" fill={C.sageInk} opacity="0.55" />
          <path d="M24 30 C30 30 34 25 34 19 C28 19 24 23 24 30Z" fill={C.sage} />
          <path d="M26 27 C29 26 32 23 33 20" stroke={C.hi} strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.8" />
        </>
      ) : age === "2-3" ? (
        <>
          <path d="M24 42 L24 22" stroke={C.wood} strokeWidth="3" strokeLinecap="round" />
          <path d="M24 31 L18 26 M24 27 L30 22" stroke={C.wood} strokeWidth="2" strokeLinecap="round" />
          <circle cx="17" cy="24" r="6" fill={C.sageInk} />
          <circle cx="31" cy="20" r="7" fill={C.sage} />
          <circle cx="24" cy="15" r="8" fill={C.sage} />
          <path d="M18 17 a8 8 0 0 0 4 6 a8 8 0 0 1 -6 -2Z" fill={C.sageInk} opacity="0.5" />
          <path d="M27 10 a8 8 0 0 1 4 5" stroke={C.hi} strokeWidth="1.4" strokeLinecap="round" fill="none" opacity="0.8" />
        </>
      ) : (
        <>
          <path d="M24 42 L24 20 M24 30 L17 24 M24 26 L32 19" stroke={C.wood} strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="14" cy="21" r="7" fill={C.forest} />
          <circle cx="34" cy="17" r="8" fill={C.sageInk} />
          <circle cx="24" cy="12" r="9.5" fill={C.sage} />
          <circle cx="18" cy="15" r="6" fill={C.sageInk} />
          <path d="M28 5 a9.5 9.5 0 0 1 5 6" stroke={C.hi} strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.8" />
          <circle cx="30" cy="22" r="1.8" fill={C.clay} />
          <circle cx="19" cy="9" r="1.6" fill={C.honey} />
        </>
      )}
    </svg>
  );
}

/* ---------- interests ---------- */
export function InterestIcon({ interest, ...p }: { interest: Interest } & SvgProps) {
  switch (interest) {
    case "nature":
      return (
        <svg {...box(p)}>
          <path d="M10 39 C10 22 22 9 39 8 C39 25 27 38 10 39Z" fill={C.sage} />
          <path d="M10 39 C10 22 22 9 39 8 C30 18 20 29 10 39Z" fill={C.sageInk} opacity="0.45" />
          <path d="M10 39 L32 15 M18 31 L17 24 M22 27 L28 27 M26 22 L25 17" stroke={C.parch} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M33 13 C35 15 36 18 36 20" stroke={C.hi} strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </svg>
      );
    case "build":
      return (
        <svg {...box(p)}>
          <rect x="7" y="27" width="16" height="13" rx="2" fill={C.clay} />
          <rect x="7" y="34" width="16" height="6" rx="1.5" fill={C.clayInk} opacity="0.5" />
          <rect x="25" y="27" width="16" height="13" rx="2" fill={C.honey} />
          <rect x="25" y="34" width="16" height="6" rx="1.5" fill={C.honeyInk} opacity="0.45" />
          <path d="M16 25 L24 11 L32 25Z" fill={C.sage} />
          <path d="M16 25 L24 11 L22 25Z" fill={C.sageInk} opacity="0.5" />
          <path d="M27 18 L30 23" stroke={C.hi} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case "art":
      return (
        <svg {...box(p)}>
          <path d="M24 7 C13 7 6 15 6 24 C6 33 13 41 21 41 C25 41 25 37 23 35 C21 32 24 29 28 30 C35 31 42 28 42 21 C42 12 34 7 24 7Z" fill={C.parch} />
          <path d="M6 24 C6 33 13 41 21 41 C25 41 25 37 23 35 C16 37 9 32 6 24Z" fill="#e3dccb" />
          <circle cx="16" cy="18" r="3.6" fill={C.clay} />
          <circle cx="25" cy="14" r="3.6" fill={C.honey} />
          <circle cx="34" cy="19" r="3.6" fill={C.sage} />
          <circle cx="14" cy="28" r="3.4" fill={C.forest} />
          <path d="M44 6 L30 26" stroke={C.wood} strokeWidth="3" strokeLinecap="round" />
          <path d="M31 24 L28 29 L32 27Z" fill={C.forest} />
        </svg>
      );
    case "move":
      return (
        <svg {...box(p)}>
          <ellipse cx="24" cy="18" rx="15" ry="5" fill={C.honey} />
          <path d="M9 18 L11 34 C11 38 37 38 37 34 L39 18 C39 23 9 23 9 18Z" fill={C.clay} />
          <path d="M9 18 L11 34 C11 37 18 38 22 38 L20 23 C14 22 9 20 9 18Z" fill={C.clayInk} opacity="0.4" />
          <path d="M13 24 L18 33 L24 25 L30 33 L35 24" stroke={C.parch} strokeWidth="1.6" fill="none" strokeLinejoin="round" />
          <path d="M30 4 L20 15 M40 7 L28 15" stroke={C.wood} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="30.5" cy="4" r="2.6" fill={C.woodLo} />
          <circle cx="40.5" cy="7" r="2.6" fill={C.woodLo} />
        </svg>
      );
    case "story":
      return (
        <svg {...box(p)}>
          <path d="M24 13 C18 9 11 9 5 11 L5 38 C11 36 18 36 24 40Z" fill={C.parch} />
          <path d="M24 13 C30 9 37 9 43 11 L43 38 C37 36 30 36 24 40Z" fill="#fffdf6" />
          <path d="M5 38 C11 36 18 36 24 40 C30 36 37 36 43 38 L43 41 C37 39 30 39 24 43 C18 39 11 39 5 41Z" fill={C.forest} />
          <path d="M9 17 L20 18 M9 22 L20 23 M9 27 L17 28 M28 18 L39 17 M28 23 L39 22" stroke={C.sageInk} strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
          <path d="M31 26 C32 31 34 33 36 34 C34 30 35 28 37 27 C35 27 33 27 31 26Z" fill={C.clay} />
          <path d="M24 13 L24 40" stroke="#d9d0bb" strokeWidth="1" />
        </svg>
      );
  }
}

/* ---------- time: a sundial dial filling a third, two thirds, whole ---------- */
export function TimeDial({ minutes, ...p }: { minutes: Minutes } & SvgProps) {
  const frac = minutes / 30;
  const a = frac * Math.PI * 2 - Math.PI / 2;
  const x = 24 + 15 * Math.cos(a);
  const y = 25 + 15 * Math.sin(a);
  const large = frac > 0.5 ? 1 : 0;
  const wedge = frac >= 1 ? "M24 10 A15 15 0 1 1 23.99 10Z" : `M24 25 L24 10 A15 15 0 ${large} 1 ${x.toFixed(2)} ${y.toFixed(2)}Z`;
  return (
    <svg {...box(p)}>
      <circle cx="24" cy="25" r="18" fill={C.wood} />
      <circle cx="24" cy="25" r="18" fill="none" stroke={C.woodLo} strokeWidth="2" />
      <circle cx="24" cy="25" r="15" fill={C.parch} />
      <path d={wedge} fill={C.honey} />
      <path d="M24 10 V13 M39 25 H36 M24 40 V37 M9 25 H12" stroke={C.woodLo} strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="24" cy="25" r="2.2" fill={C.forest} />
      <path d="M34 11 a18 18 0 0 1 6 7" stroke={C.hi} strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.6" />
    </svg>
  );
}

/* ---------- ways of learning ---------- */
export function WayIcon({ way, ...p }: { way: Way } & SvgProps) {
  switch (way) {
    case "mover":
      return (
        <svg {...box(p)}>
          <path d="M14 10 L24 10 L25 26 C31 27 38 29 40 33 L40 37 L10 37 L10 29 C12 27 13 22 14 10Z" fill={C.clay} />
          <path d="M10 33 L40 33 L40 37 L10 37Z" fill={C.clayInk} />
          <path d="M14 10 L18 10 L17 30 L10 31 C12 27 13 22 14 10Z" fill={C.clayInk} opacity="0.35" />
          <path d="M16 16 H23 M16 21 H24" stroke={C.parch} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M3 24 H8 M2 30 H7 M5 18 H9" stroke={C.sageInk} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "watcher":
      return (
        <svg {...box(p)}>
          <circle cx="20" cy="20" r="12" fill={C.sageLt} opacity="0.6" />
          <circle cx="20" cy="20" r="12" fill="none" stroke={C.forest} strokeWidth="4" />
          <path d="M29 29 L40 40" stroke={C.wood} strokeWidth="6" strokeLinecap="round" />
          <path d="M14 22 C14 17 17 14 21 14" stroke={C.hi} strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M18 26 C18 22 21 19 25 19 C25 23 22 26 18 26Z" fill={C.sage} />
        </svg>
      );
    case "talker":
      return (
        <svg {...box(p)}>
          <path d="M6 10 H32 C35 10 37 12 37 15 V26 C37 29 35 31 32 31 H18 L10 38 L11 31 H6 C3 31 3 29 3 26 V15 C3 12 4 10 6 10Z" fill={C.honey} />
          <path d="M3 22 V26 C3 29 4 31 6 31 H11 L10 38 L18 31 H22 C12 30 5 27 3 22Z" fill={C.honeyInk} opacity="0.35" />
          <circle cx="12" cy="20.5" r="2.2" fill={C.forest} />
          <circle cx="20" cy="20.5" r="2.2" fill={C.forest} />
          <circle cx="28" cy="20.5" r="2.2" fill={C.forest} />
          <path d="M33 17 C38 13 44 15 45 20 C41 19 37 20 33 17Z" fill={C.sage} />
        </svg>
      );
    case "maker":
      return (
        <svg {...box(p)}>
          <path d="M8 30 C8 22 13 17 19 17 L19 9 C19 7 23 7 23 9 L23 18 L25 7 C25 5 29 5 29 7 L28 19 L31 9 C31 7 35 7 35 9 L33 22 L37 16 C38 14 42 15 41 18 L35 32 C33 38 28 41 22 41 C14 41 8 37 8 30Z" fill={C.clay} />
          <path d="M8 30 C8 37 14 41 22 41 C17 38 13 34 13 27 C13 23 15 20 19 17 C13 17 8 22 8 30Z" fill={C.clayInk} opacity="0.4" />
          <circle cx="23" cy="30" r="5" fill={C.honey} />
          <path d="M21 28 L25 32 M25 28 L21 32" stroke={C.honeyInk} strokeWidth="1.2" />
        </svg>
      );
  }
}

/* ---------- decoration ---------- */

/** A leaf pressed between journal pages. */
export function PressedLeaf({ tone = "sage", ...p }: { tone?: "sage" | "honey" | "clay" } & SvgProps) {
  const fill = tone === "honey" ? C.honey : tone === "clay" ? C.clay : C.sage;
  const ink = tone === "honey" ? C.honeyInk : tone === "clay" ? C.clayInk : C.sageInk;
  return (
    <svg {...box(p, "0 0 80 110")}>
      <path d="M40 106 C38 92 39 84 40 76" stroke={ink} strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <path d="M40 78 C14 70 6 44 14 20 C22 26 30 18 40 4 C50 18 58 26 66 20 C74 44 66 70 40 78Z" fill={fill} opacity="0.9" />
      <path d="M40 78 C14 70 6 44 14 20 C22 26 30 18 40 4 C34 30 36 56 40 78Z" fill={ink} opacity="0.22" />
      <path d="M40 76 L40 10 M40 60 L22 46 M40 60 L58 46 M40 44 L24 30 M40 44 L56 30 M40 28 L30 18 M40 28 L50 18" stroke={C.parch} strokeWidth="1.4" strokeLinecap="round" opacity="0.75" />
    </svg>
  );
}

/** The explorer's badge: their age as a plant inside a ring, their interest on a tag. */
export function ExplorerBadge({ age, interest, ...p }: { age: Age; interest: Interest } & SvgProps) {
  return (
    <svg {...box(p, "0 0 96 96")}>
      <circle cx="46" cy="50" r="40" fill={C.forest} />
      <circle cx="46" cy="50" r="40" fill="none" stroke={C.honey} strokeWidth="3" strokeDasharray="2 5" strokeLinecap="round" />
      <circle cx="46" cy="50" r="31" fill={C.parch} />
      <path d="M74 26 a40 40 0 0 1 8 14" stroke="#fff" strokeOpacity="0.35" strokeWidth="3" strokeLinecap="round" fill="none" />
      <svg x="22" y="24" width="48" height="48" viewBox="0 0 48 48">
        <AgePlantInner age={age} />
      </svg>
      <circle cx="74" cy="74" r="17" fill={C.honey} />
      <svg x="62" y="62" width="24" height="24" viewBox="0 0 48 48">
        <InterestInner interest={interest} />
      </svg>
    </svg>
  );
}
// Inner content without the outer <svg>, for composition.
function AgePlantInner({ age }: { age: Age }) {
  const el = AgePlant({ age });
  return <>{el.props.children}</>;
}
function InterestInner({ interest }: { interest: Interest }) {
  const el = InterestIcon({ interest });
  return <>{el.props.children}</>;
}
