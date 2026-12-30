import type { ReactNode } from "react";
import { Flowers, GRAIN, Grass, Oak, Pine, RoundTree } from "@/components/explore/HeroLandscape";
import leafStyles from "@/components/explore/heroLandscape.module.css";
import { ribbon, through, type Pt } from "./curves";
import { Cottage, Fence, Picnic, Tent } from "./Scenery";
import { FORKS, ROAD, VALLEY } from "./valleyMap";

/*
  The valley under the clouds: blue ridges in the haze, round hills folding
  over one another with fields and hedgerows, a village on a shoulder, and a
  road coming down to the crossroads where the signpost stands. The meadow at
  the front fades into the ground of the first section, so the land simply
  carries on down the page.

  Each hill is lit from the upper right and pales into mist at its foot,
  which is what separates it from the hill in front.
*/
type HillShape = { n: number; crest: Pt[]; top: string; foot: string; rim: number; furrows?: number; depth: "far" | "mid" | "near" };

const HILLS: HillShape[] = [
  { n: 1, depth: "far", rim: 0, top: "#a9c3cd", foot: "#dbe5e3", crest: [[-20, 190], [120, 140], [260, 96], [390, 142], [520, 176], [660, 122], [800, 66], [930, 118], [1060, 160], [1200, 104], [1330, 82], [1460, 130]] },
  { n: 2, depth: "far", rim: 1.5, top: "#9dbdb4", foot: "#d5e3d6", crest: [[-20, 236], [150, 200], [330, 176], [500, 206], [670, 236], [840, 198], [1010, 170], [1180, 198], [1320, 214], [1460, 186]] },
  { n: 3, depth: "far", rim: 2, furrows: 5, top: "#97b97f", foot: "#cfe0bd", crest: [[-20, 330], [180, 330], [420, 344], [600, 336], [760, 300], [920, 262], [1080, 246], [1240, 262], [1380, 300], [1460, 326]] },
  { n: 4, depth: "mid", rim: 2.6, furrows: 6, top: "#86ad69", foot: "#c0d6a6", crest: [[-20, 330], [110, 302], [260, 292], [420, 306], [580, 340], [740, 376], [880, 410], [1040, 452], [1200, 490], [1460, 530]] },
  { n: 5, depth: "mid", rim: 3, furrows: 6, top: "#78a05d", foot: "#b5cf98", crest: [[560, 640], [700, 590], [800, 552], [910, 514], [1030, 476], [1160, 446], [1300, 432], [1460, 442]] },
  { n: 6, depth: "mid", rim: 3.2, furrows: 5, top: "#6c9653", foot: "#a9c78b", crest: [[-20, 470], [100, 446], [240, 444], [380, 470], [520, 514], [660, 562], [800, 606], [940, 650]] },
  { n: 7, depth: "near", rim: 4, top: "#86ad66", foot: "#dfe9cf", crest: [[-20, 596], [160, 580], [340, 584], [520, 604], [700, 616], [880, 608], [1060, 596], [1240, 584], [1460, 590]] },
];

/** Carried on past both edges and the foot of the drawing: from the start of the walk you see more of it. */
const wide = (c: Pt[]): Pt[] => [[c[0][0] - 420, c[0][1] + 26], ...c, [c[c.length - 1][0] + 420, c[c.length - 1][1] + 22]];
const silhouette = (c: Pt[]) => `${through(wide(c))}V1700H${c[0][0] - 420}Z`;

/** Mown stripes that follow the roll of the hill. */
function Furrows({ hill }: { hill: HillShape }) {
  return (
    <g fill="none" stroke="#f4f0c4" strokeLinecap="round">
      {Array.from({ length: hill.furrows ?? 0 }, (_, i) => {
        const k = i + 1;
        const mid = hill.crest.length / 2;
        return (
          <path
            key={i}
            d={through(hill.crest.map(([x, y], j) => [x, y + k * (15 + k * 2.6) + Math.abs(j - mid) * k * 1.3] as Pt))}
            strokeWidth={2 + k * 1.5}
            opacity={0.26 - k * 0.028}
          />
        );
      })}
    </g>
  );
}

function Road({ pts }: { pts: [number, number, number][] }) {
  return (
    <>
      <path d={ribbon(pts, 0.8 + pts[pts.length - 1][2] * 0.07)} fill="#cfb47a" />
      <path d={ribbon(pts)} fill="#f7ebc8" />
    </>
  );
}

const LIFE: Record<number, ReactNode> = {
  2: (
    <>
      {[[300, 184], [318, 182], [332, 184], [980, 178], [1000, 176], [1016, 178]].map(([x, y]) => (
        <Pine key={x} x={x} y={y} s={0.22} fill="#86a89d" depth="far" />
      ))}
    </>
  ),
  3: (
    <>
      <Cottage x={1150} y={262} s={0.42} />
      <Cottage x={1184} y={266} s={0.36} roof="#b9785f" flip />
      <Cottage x={1122} y={272} s={0.34} roof="#8f6a44" />
      <Pine x={1210} y={260} s={0.4} fill="#6f9468" depth="far" />
      <Pine x={1228} y={264} s={0.32} fill="#7b9f72" depth="far" />
      <RoundTree x={1096} y={252} s={0.34} fill="#7ea26d" depth="far" />
      <RoundTree x={820} y={288} s={0.36} fill="#7ea26d" depth="far" />
      <Pine x={842} y={284} s={0.36} fill="#6f9468" depth="far" />
      <RoundTree x={1330} y={282} s={0.4} fill="#7ea26d" depth="far" flip />
    </>
  ),
  4: (
    <>
      <Cottage x={330} y={314} s={0.72} />
      <Cottage x={392} y={326} s={0.6} roof="#8f6a44" flip />
      <Cottage x={272} y={316} s={0.56} roof="#b9785f" />
      <RoundTree x={226} y={302} s={0.62} fill="#6f9a5c" depth="mid" />
      <Pine x={450} y={318} s={0.66} fill="#5c8553" depth="mid" />
      <Pine x={476} y={324} s={0.52} fill="#69925c" depth="mid" />
      <Fence x={500} y={338} posts={6} s={0.5} />
      <Oak x={620} y={358} s={0.62} fill="#76a062" depth="mid" />
      <RoundTree x={70} y={316} s={0.7} fill="#6f9a5c" depth="mid" flip />
    </>
  ),
  5: (
    <>
      <Oak x={1130} y={462} s={0.95} fill="#5f8a50" depth="mid" />
      <RoundTree x={1186} y={454} s={0.7} fill="#6f9a5c" depth="mid" flip />
      <Pine x={1290} y={438} s={0.92} fill="#4d7748" depth="mid" />
      <Pine x={1324} y={440} s={0.74} fill="#5c8553" depth="mid" />
      <Flowers x={1060} y={488} s={0.7} />
      <Flowers x={820} y={556} s={0.7} />
    </>
  ),
  6: (
    <>
      <Tent x={238} y={474} s={0.95} />
      <Pine x={120} y={456} s={0.98} fill="#4d7748" depth="mid" />
      <Pine x={156} y={458} s={0.78} fill="#5c8553" depth="mid" />
      <RoundTree x={330} y={468} s={0.72} fill="#62904f" depth="mid" />
      <Flowers x={420} y={496} s={0.8} />
    </>
  ),
  7: (
    <>
      <Picnic x={1346} y={612} s={0.92} />
      <Oak x={1418} y={606} s={1.15} fill="#4a7448" depth="near" />
      <Pine x={44} y={604} s={1.3} fill="#3f6844" depth="near" />
      <Pine x={92} y={602} s={0.96} fill="#4d7748" depth="near" />
      <Fence x={556} y={632} posts={5} s={0.9} />
      {[24, 150, 300, 420, 560, 640, 1010, 1080, 1200, 1290, 1400].map((x, i) => (
        <Grass key={x} x={x} y={636 + ((i * 29) % 84)} s={0.9 + (i % 3) * 0.28} fill={i % 2 ? "#6c9653" : "#7fa765"} />
      ))}
      <Flowers x={520} y={702} s={1.25} />
      <Flowers x={240} y={712} s={1.1} />
      <Flowers x={960} y={724} s={1.3} />
      <Flowers x={1230} y={690} s={1.2} />
      <Flowers x={660} y={640} s={0.95} />
    </>
  ),
};

export function Valley() {
  return (
    <div className={leafStyles.landscape} aria-hidden="true" data-journey-land>
      <svg className={leafStyles.art} viewBox={`0 0 ${VALLEY.w} ${VALLEY.h}`} preserveAspectRatio="xMidYMax slice" focusable="false">
        <defs>
          <pattern id="ve-grain" width="160" height="160" patternUnits="userSpaceOnUse">
            <image href={GRAIN} width="160" height="160" />
          </pattern>
          {/* Light from the upper right, shade gathering lower left. */}
          <linearGradient id="vy-shade" x1="1" y1="0" x2="0" y2="0.55">
            <stop offset="0" stopColor="#fff3c0" stopOpacity="0.34" />
            <stop offset="0.45" stopColor="#fff3c0" stopOpacity="0" />
            <stop offset="1" stopColor="#24503a" stopOpacity="0.2" />
          </linearGradient>
          {HILLS.map((h) => {
            const top = Math.min(...h.crest.map((c) => c[1]));
            return (
              <linearGradient key={h.n} id={`vy-${h.n}`} gradientUnits="userSpaceOnUse" x1="0" y1={top} x2="0" y2={h.n === 7 ? 752 : top + 200}>
                <stop offset="0" stopColor={h.top} />
                <stop offset="1" stopColor={h.foot} />
              </linearGradient>
            );
          })}
          {HILLS.map((h) => (
            <clipPath key={h.n} id={`vy-c${h.n}`}>
              <path d={silhouette(h.crest)} />
            </clipPath>
          ))}
        </defs>
        {HILLS.map((h) => (
          <g key={h.n} data-hill={h.n}>
            <path d={silhouette(h.crest)} fill={`url(#vy-${h.n})`} />
            <g clipPath={`url(#vy-c${h.n})`}>
              <Furrows hill={h} />
              {h.n < 7 && <path d={silhouette(h.crest)} fill="url(#vy-shade)" />}
              {h.n > 2 && h.n < 7 && <path d={silhouette(h.crest)} fill="url(#ve-grain)" opacity={0.16 + h.n * 0.04} />}
              {h.n === 7 && FORKS.map((f, i) => <Road key={i} pts={f} />)}
              {ROAD.filter((r) => r.hill === h.n).map((r, i) => (
                <Road key={i} pts={r.pts} />
              ))}
            </g>
            {h.rim > 0 && <path d={through(wide(h.crest))} fill="none" stroke="#fff0b8" strokeWidth={h.rim} strokeLinecap="round" className={leafStyles.rim} style={{ ["--rim" as string]: 0.75 }} />}
            {LIFE[h.n]}
          </g>
        ))}
      </svg>
      <div className={leafStyles.leaves} data-wind-leaves data-leaf-class={leafStyles.leaf} />
    </div>
  );
}
