import type { ReactNode } from "react";
import { Flowers, Grass, Oak, Pine } from "@/components/explore/HeroLandscape";
import { ROADSIDE, type RoadsideKind } from "./walkMap";
import styles from "./journey.module.css";

/*
  The walk to the signpost, filmed from behind: the rise in front of the
  valley, the road over it, what stands beside the road, and two explorers
  seen from the back. Everything here is only a picture; walkMotion.ts puts
  each piece where the camera sees it. Every drawing stands on y = 0.
*/
const KIND: Record<RoadsideKind, ReactNode> = {
  oak: <Oak x={0} y={-16} fill="#4a7448" depth="near" />,
  young: <Oak x={0} y={-16} fill="#5f8a50" depth="near" flip />,
  pine: <Pine x={0} y={-12} fill="#3f6844" depth="near" />,
  grass: <Grass x={0} y={0} fill="#6c9653" />,
  flowers: <Flowers x={0} y={0} />,
  post: (
    <>
      <path d="M-5 0V-40Q0 -46 5 -40V0Z" fill="#8a6644" />
      <path d="M1 0V-43Q4 -43 5 -40V0Z" fill="#6c4c2e" />
      <ellipse cx="0" cy="0" rx="12" ry="3" fill="#1e3326" opacity="0.16" />
    </>
  ),
};

/** A grown-up and a child, hand in hand, from behind. The grown-up is 200 units tall. */
export function Walkers() {
  return (
    <g data-walkers>
      <ellipse cx="4" cy="1" rx="86" ry="9" fill="#24392c" opacity="0.22" />
      {/* Legs swing on their own; the rest of each body rides above them. */}
      <g data-leg="0"><path d="M-46 -84H-25L-27 -7H-42Z" fill="#3f5a49" /><path d="M-45 -10H-26Q-23 0 -29 0H-43Q-48 0 -45 -10Z" fill="#6c4c2e" /></g>
      <g data-leg="1"><path d="M-27 -84H-6L-10 -7H-25Z" fill="#36503f" /><path d="M-26 -10H-7Q-4 0 -10 0H-24Q-29 0 -26 -10Z" fill="#5e4329" /></g>
      <g data-body="0">
        {/* near hand reaching down to the child's */}
        <path d="M-6 -140Q14 -122 24 -88" stroke="#e3b850" strokeWidth="15" strokeLinecap="round" fill="none" />
        <circle cx="26" cy="-80" r="6.5" fill="#9a6747" />
        <path d="M-47 -140Q-61 -118 -57 -90" stroke="#d9ab42" strokeWidth="15" strokeLinecap="round" fill="none" />
        <circle cx="-56" cy="-82" r="6.5" fill="#9a6747" />
        <path d="M-51 -132Q-50 -152 -26 -152Q-3 -152 -2 -132L-3 -74Q-26 -67 -49 -74Z" fill="#eac66b" />
        <path d="M-51 -132Q-50 -146 -38 -150L-36 -71L-49 -74Z" fill="#c99a3a" opacity="0.45" />
        {/* satchel */}
        <path d="M-46 -146L-9 -84" stroke="#7d5a37" strokeWidth="4" />
        <path d="M-20 -94H8Q11 -94 11 -91V-73Q11 -67 5 -67H-17Q-23 -67 -23 -73V-91Q-23 -94 -20 -94Z" fill="#8f6a44" />
        <path d="M-23 -90H11V-83Q-6 -76 -23 -83Z" fill="#7a5735" />
        <rect x="-33" y="-162" width="14" height="14" fill="#8a5a3d" />
        {/* curls gathered on top */}
        <circle cx="-26" cy="-174" r="18" fill="#3b2a20" />
        <circle cx="-41" cy="-169" r="8" fill="#3b2a20" /><circle cx="-11" cy="-169" r="8" fill="#3b2a20" />
        <circle cx="-26" cy="-194" r="10" fill="#3b2a20" /><circle cx="-34" cy="-190" r="6" fill="#3b2a20" /><circle cx="-18" cy="-190" r="6" fill="#3b2a20" />
        <path d="M-38 -186Q-26 -179 -14 -186" stroke="#d58b70" strokeWidth="5" strokeLinecap="round" fill="none" />
      </g>
      <g data-leg="2"><path d="M36 -48H51L49 -6H38Z" fill="#7b9368" /><path d="M36 -9H51Q54 0 48 0H38Q33 0 36 -9Z" fill="#c25f3f" /></g>
      <g data-leg="3"><path d="M50 -48H65L63 -6H52Z" fill="#6e865c" /><path d="M50 -9H65Q68 0 62 0H52Q47 0 50 -9Z" fill="#b05236" /></g>
      <g data-body="1">
        <path d="M39 -90Q29 -86 27 -78" stroke="#c97b5f" strokeWidth="11" strokeLinecap="round" fill="none" />
        <path d="M63 -90Q74 -74 71 -58" stroke="#c97b5f" strokeWidth="11" strokeLinecap="round" fill="none" />
        <circle cx="71" cy="-52" r="5" fill="#edbf9d" />
        <path d="M34 -84Q35 -98 51 -98Q66 -98 67 -84L68 -42Q51 -37 33 -42Z" fill="#d58b70" />
        {/* the backpack, with the Village Explorers leaf */}
        <path d="M37 -82Q37 -94 51 -94Q64 -94 64 -82V-52Q64 -46 58 -46H43Q37 -46 37 -52Z" fill="#5f8a5c" />
        <path d="M41 -64H60V-53Q60 -50 57 -50H44Q41 -50 41 -53Z" fill="#4a7350" />
        <path d="M46 -70C45 -80 50 -87 57 -88C58 -80 54 -71 46 -70Z" fill="#f7f3e8" />
        <rect x="46" y="-105" width="10" height="9" fill="#e2b08c" />
        <circle cx="51" cy="-114" r="13" fill="#cfa05e" />
        {/* sun hat */}
        <ellipse cx="51" cy="-117" rx="22" ry="6.5" fill="#f3e3b6" />
        <path d="M38 -118Q38 -135 51 -135Q64 -135 64 -118Q51 -113 38 -118Z" fill="#fbf0cf" />
        <path d="M38 -119Q51 -113 64 -119V-123Q51 -117 38 -123Z" fill="#d58b70" />
      </g>
    </g>
  );
}

export function Walk() {
  return (
    <div className={`${styles.track} ${styles.walkTrack}`} aria-hidden="true">
      <div className={styles.walk} data-walk>
        <svg width="100%" height="100%" focusable="false">
          <defs>
            <linearGradient id="ve-walk-ground" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8fb56e" />
              <stop offset="0.5" stopColor="#7ba55e" />
              <stop offset="1" stopColor="#66914f" />
            </linearGradient>
            <clipPath id="ve-walk-clip">
              <path data-walk-clip />
            </clipPath>
          </defs>
          <path data-walk-ground fill="url(#ve-walk-ground)" />
          <path data-walk-rim fill="none" stroke="#fff0b8" strokeWidth="4" opacity="0.75" />
          <g clipPath="url(#ve-walk-clip)">
            <path data-walk-verge fill="#cfb47a" />
            <path data-walk-road fill="#f7ebc8" />
          </g>
          {ROADSIDE.map((r, i) => (
            <g key={i} data-roadside={i}>
              {KIND[r.kind]}
            </g>
          ))}
          <Walkers />
        </svg>
      </div>
    </div>
  );
}
