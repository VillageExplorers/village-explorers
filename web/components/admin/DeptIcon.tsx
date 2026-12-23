import type { DeptKey } from "@/lib/admin/departments";

/*
  One small storybook object per department, in the same hand as the public
  site's illustrations: flat palette fills, a darker shade on the lower left,
  a pale highlight on the upper right. They read on parchment and on forest.
  Decorative: the department's name is always beside them.
*/
const C = {
  forest: "#304d3b", deep: "#24392c", sage: "#91ad80", sageInk: "#4f6b42", sageLt: "#b9cdaa",
  honey: "#eac66b", honeyInk: "#b8902f", clay: "#d58b70", clayInk: "#9a4e35",
  parch: "#f7f3e8", parchLo: "#e3dccb", wood: "#8f6a44", woodLo: "#6c4c2e", hi: "#fff8e6",
};

const ART: Record<DeptKey, React.ReactNode> = {
  // Sunrise over the hills
  dashboard: (
    <>
      <circle cx="26" cy="21" r="10" fill={C.honey} />
      <path d="M18 27 A10 10 0 0 1 17 17 A12 12 0 0 0 25 31Z" fill={C.honeyInk} opacity="0.45" />
      <path d="M26 5v3M38 9l-2 2.4M42 21h-3M14 9l2 2.4" stroke={C.honey} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M4 40 C10 27 21 25 29 33 L33 40Z" fill={C.sage} />
      <path d="M16 40 C23 29 36 28 44 40Z" fill={C.sageInk} />
      <path d="M4 40h40" stroke={C.sageInk} strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // A cottage
  families: (
    <>
      <path d="M10 23h28v17H10z" fill={C.parch} />
      <path d="M10 23h9v17h-9z" fill={C.parchLo} />
      <path d="M5 24 L24 8 L43 24 L39 27 L24 15 L9 27Z" fill={C.clay} />
      <path d="M5 24 L24 8 L24 15 L9 27Z" fill={C.clayInk} opacity="0.55" />
      <path d="M32 10h5v8l-5-4z" fill={C.wood} />
      <path d="M20 40v-8a4 4 0 0 1 8 0v8z" fill={C.wood} />
      <circle cx="26" cy="35" r="0.9" fill={C.honey} />
      <rect x="31" y="28" width="5" height="5" rx="1" fill={C.honey} />
      <rect x="12.5" y="28" width="5" height="5" rx="1" fill={C.honey} />
    </>
  ),
  // A pencil growing leaves
  learning: (
    <>
      <path d="M12 40 L15 30 L33 12 L40 19 L22 37Z" fill={C.honey} />
      <path d="M12 40 L15 30 L33 12 L35.4 14.4 L17 33Z" fill={C.honeyInk} opacity="0.45" />
      <path d="M12 40 L15 30 L22 37Z" fill={C.parch} />
      <path d="M12 40 L13.3 35.6 L16.4 38.7Z" fill={C.woodLo} />
      <path d="M33 12 L36 9 C38 7 45 14 43 16 L40 19Z" fill={C.clay} />
      <path d="M22 23 C14 23 9 17 9 10 C17 10 22 15 22 23Z" fill={C.sage} />
      <path d="M22 23 C14 23 9 17 9 10 C12 15 16 19 22 23Z" fill={C.sageInk} opacity="0.55" />
      <path d="M31 27 C31 34 36 38 42 38 C42 31 38 27 31 27Z" fill={C.sage} />
    </>
  ),
  // A letter sealed with a leaf
  communication: (
    <>
      <rect x="5" y="12" width="38" height="26" rx="3.5" fill={C.parch} />
      <path d="M5 34.5V15l17 12L7 37.4A3.5 3.5 0 0 1 5 34.5Z" fill={C.parchLo} />
      <path d="M6 13.5 L24 28 L42 13.5" stroke={C.wood} strokeWidth="2.2" strokeLinejoin="round" fill="none" />
      <circle cx="24" cy="28" r="7" fill={C.clay} />
      <path d="M18.4 32.2 A7 7 0 0 1 19 23 A9 9 0 0 0 26 34.7Z" fill={C.clayInk} opacity="0.5" />
      <path d="M20.5 31.5 C20.5 27 23 24.5 27.6 24.4 C27.6 29 25 31.4 20.5 31.5Z" fill={C.hi} />
    </>
  ),
  // A clipboard
  forms: (
    <>
      <rect x="9" y="9" width="30" height="33" rx="4" fill={C.wood} />
      <rect x="13" y="14" width="22" height="24" rx="1.5" fill={C.parch} />
      <path d="M13 14h5v24h-3.5A1.5 1.5 0 0 1 13 36.5z" fill={C.parchLo} />
      <rect x="17.5" y="5.5" width="13" height="8" rx="3" fill={C.honey} />
      <path d="M17 21.5l1.8 1.8 3-3.4M17 30l1.8 1.8 3-3.4" stroke={C.sageInk} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M25 22h7M25 30.5h7" stroke={C.wood} strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  // An open book with a pressed leaf
  resources: (
    <>
      <path d="M4 13 C11 9 19 10 24 14 C29 10 37 9 44 13 V39 C37 35 29 36 24 40 C19 36 11 35 4 39Z" fill={C.clay} />
      <path d="M7 12.5 C13 9.5 20 10.8 24 14.5 V36.5 C19 33 13 32.5 7 34.8Z" fill={C.parchLo} />
      <path d="M41 12.5 C35 9.5 28 10.8 24 14.5 V36.5 C29 33 35 32.5 41 34.8Z" fill={C.parch} />
      <path d="M11 19c3-1 6-.8 9 .6M11 25c3-1 6-.8 9 .6" stroke={C.wood} strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M28 30 C27 22 31 17 38 16 C38.5 24 35 29 28 30Z" fill={C.sage} />
      <path d="M28 30 L36 19" stroke={C.sageInk} strokeWidth="1.5" strokeLinecap="round" />
    </>
  ),
  // An acorn: small now, growing
  memberships: (
    <>
      <path d="M13 21 C13 33 19 40 24 43 C29 40 35 33 35 21Z" fill={C.honey} />
      <path d="M13 21 C13 33 19 40 24 43 C20 37 18 30 18 21Z" fill={C.honeyInk} opacity="0.5" />
      <path d="M9 21 C9 13 16 10 24 10 C32 10 39 13 39 21 C39 24 9 24 9 21Z" fill={C.wood} />
      <path d="M9 21 C9 16 12 13 16 11.5 C14 15 14 20 16 23 C12 23 9 22.5 9 21Z" fill={C.woodLo} />
      <path d="M24 10 C24 7 25 5 28 4" stroke={C.wood} strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M31 27c-.3 3-1.4 5.6-3 8" stroke={C.hi} strokeWidth="1.8" strokeLinecap="round" fill="none" />
    </>
  ),
  // A compass
  operations: (
    <>
      <circle cx="24" cy="25" r="18" fill={C.wood} />
      <circle cx="24" cy="25" r="14" fill={C.parch} />
      <path d="M14.5 35.2 A14 14 0 0 1 17 12.9 A17 17 0 0 0 25 39Z" fill={C.parchLo} />
      <path d="M32 15 L27.5 28.5 L20.5 21.5Z" fill={C.clay} />
      <path d="M16 35 L20.5 21.5 L27.5 28.5Z" fill={C.sageInk} />
      <circle cx="24" cy="25" r="2" fill={C.honey} />
      <rect x="21" y="3" width="6" height="5" rx="2" fill={C.honey} />
    </>
  ),
  // A signpost on the trail
  website: (
    <>
      <path d="M22 10h4v33h-4z" fill={C.woodLo} />
      <path d="M9 11h26l6 5.5-6 5.5H9z" fill={C.honey} />
      <path d="M9 11h5v11H9z" fill={C.honeyInk} opacity="0.45" />
      <path d="M39 25H14l-6 5 6 5h25z" fill={C.sage} />
      <path d="M8 30l6 5h25v-3H11.6z" fill={C.sageInk} opacity="0.5" />
      <path d="M17 16.5h13M19 30h14" stroke={C.parch} strokeWidth="2" strokeLinecap="round" />
      <path d="M14 43h20" stroke={C.sage} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  // A key with a leaf tag
  settings: (
    <>
      <circle cx="16" cy="17" r="11" fill={C.honey} />
      <path d="M8.5 25 A11 11 0 0 1 9.5 8 A13 13 0 0 0 18 27.8Z" fill={C.honeyInk} opacity="0.5" />
      <circle cx="16" cy="17" r="4.5" fill={C.woodLo} />
      <path d="M22.5 26 L26 22.5 L42 38.5 L38.5 42Z" fill={C.honey} />
      <path d="M33 36.5l-4 4M37.5 41l-3 3" stroke={C.honey} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M27 14 C29 7 35 5 42 6 C42 13 36 17 27 14Z" fill={C.sage} />
      <path d="M27 14 L38 8.5" stroke={C.sageInk} strokeWidth="1.5" strokeLinecap="round" />
    </>
  ),
};

export function DeptIcon({ dept, size = 28, className }: { dept: DeptKey; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden="true" focusable="false">
      {ART[dept]}
    </svg>
  );
}
