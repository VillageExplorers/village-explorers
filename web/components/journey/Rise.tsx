import type { ReactNode } from "react";
import { Flowers, Grass, Oak, Pine, RoundTree } from "@/components/explore/HeroLandscape";
import { through, type Pt } from "./curves";
import { Cottage, Fence, Picnic, Tent } from "./Scenery";
import styles from "./journey.module.css";

/*
  The land between two sections. Instead of one colour block ending and the
  next beginning, three hills roll from the ground above to the ground below,
  a little later in the day each time. The road crosses here (Journey.tsx),
  so the middle is kept open. The grounds themselves are in
  journey.module.css and must match `from` and `to`.
*/
type Layer = [top: string, foot: string];
type Land = { from: string; to: string; hills: [Layer, Layer, Layer]; turn?: boolean; /** How the land rolls between the two sides: 0 dips, 1 swells, 2 folds. */ shape?: 0 | 1 | 2; life: ReactNode };

const G = { morning: "#dfe9cf", meadow: "#e7edd2", noon: "#f0ecd0", wheat: "#f6e8c6", gold: "#f6e2c4", wood: "#304d3b", rose: "#f4dccf", dusk: "#f0e3d6", sage: "#dde3d3" };

const LANDS = {
  philosophy: {
    from: G.morning, to: G.meadow, hills: [["#bdd4a4", "#dce8ca"], ["#a9c68c", "#d3e2bd"], ["#bcd39b", G.meadow]],
    life: (<>
      <Oak x={150} y={98} s={0.8} fill="#7fa56a" depth="mid" /><RoundTree x={214} y={104} s={0.6} fill="#8fb27a" depth="mid" />
      <Pine x={1290} y={206} s={1} fill="#6b935a" depth="mid" /><Pine x={1328} y={208} s={0.8} fill="#7ba268" depth="mid" /><Cottage x={1200} y={208} s={0.8} />
      <RoundTree x={80} y={290} s={1.2} fill="#7fa56a" depth="near" /><Flowers x={250} y={316} s={1.3} /><Flowers x={1180} y={330} s={1.2} />
    </>),
  },
  week: {
    from: G.meadow, to: G.noon, turn: true, shape: 1, hills: [["#c6d79c", "#e4ebc9"], ["#cdd48a", "#e8e8c0"], ["#dcd9a0", G.noon]],
    life: (<>
      <RoundTree x={1250} y={88} s={0.7} fill="#93b277" depth="mid" /><Tent x={1130} y={104} s={0.85} />
      <Oak x={150} y={208} s={1} fill="#86a865" depth="mid" /><Fence x={210} y={214} posts={6} s={0.9} />
      <RoundTree x={1370} y={294} s={1.1} fill="#93b277" depth="near" /><Flowers x={1250} y={322} s={1.3} /><Flowers x={170} y={330} s={1.2} />
    </>),
  },
  table: {
    from: G.noon, to: G.wheat, shape: 2, hills: [["#dfd28c", "#efe8ba"], ["#e2c878", "#f2e0ac"], ["#ecd394", G.wheat]],
    life: (<>
      <RoundTree x={170} y={102} s={0.7} fill="#a9b26a" depth="mid" /><Cottage x={250} y={112} s={0.62} />
      <Picnic x={1190} y={214} s={1.05} /><Oak x={1320} y={210} s={1.05} fill="#a3a95f" depth="mid" />
      <Grass x={120} y={316} s={1.5} fill="#cda94f" /><Grass x={170} y={326} s={1.3} fill="#d6b661" /><Grass x={1250} y={330} s={1.4} fill="#cda94f" />
    </>),
  },
  "how-it-works": {
    from: G.wheat, to: G.gold, turn: true, hills: [["#e8cb88", "#f4e0b4"], ["#e0b67c", "#f1d6ac"], ["#eccb9b", G.gold]],
    life: (<>
      <Oak x={1270} y={92} s={0.8} fill="#b9a45c" depth="mid" /><Fence x={1100} y={104} posts={5} s={0.7} />
      <RoundTree x={160} y={206} s={0.95} fill="#bf9a57" depth="mid" /><Cottage x={250} y={218} s={0.8} roof="#a5644c" />
      <Flowers x={1290} y={322} s={1.4} /><Grass x={130} y={326} s={1.4} fill="#c99f58" />
    </>),
  },
  inside: {
    from: G.gold, to: G.wood, shape: 1, hills: [["#b9b27c", "#d6c798"], ["#6b8a5c", "#71906a"], ["#3b5d46", G.wood]],
    life: (<>
      {[70, 130, 196, 250, 1130, 1186, 1250, 1318, 1380].map((x, i) => <Pine key={x} x={x} y={106 + (i % 3) * 6} s={0.7 + (i % 3) * 0.12} fill={i % 2 ? "#7f9460" : "#8c9e6a"} depth="mid" />)}
      {[30, 104, 172, 260, 330, 1080, 1160, 1236, 1300, 1396].map((x, i) => <Pine key={x} x={x} y={218 + (i % 3) * 6} s={1.05 + (i % 3) * 0.16} fill={i % 2 ? "#45694b" : "#4f7553"} depth="mid" />)}
      {[56, 140, 1270, 1350].map((x, i) => <Pine key={x} x={x} y={332 + (i % 2) * 12} s={1.5} fill="#28412f" depth="near" />)}
    </>),
  },
  founders: {
    from: G.wood, to: G.rose, turn: true, shape: 2, hills: [["#46654e", "#587460"], ["#a78c79", "#cda995"], ["#e0ad97", G.rose]],
    life: (<>
      {[60, 120, 190, 1240, 1310, 1380].map((x, i) => <Pine key={x} x={x} y={98 + (i % 2) * 8} s={0.95} fill="#3a5843" depth="mid" />)}
      <Cottage x={1160} y={218} s={0.95} /><Cottage x={1238} y={222} s={0.8} roof="#8f6a44" flip /><RoundTree x={200} y={208} s={0.9} fill="#8b8a67" depth="mid" />
      <Oak x={90} y={318} s={1.2} fill="#8d9a72" depth="near" /><Flowers x={1250} y={330} s={1.4} />
    </>),
  },
  memberships: {
    from: G.rose, to: G.dusk, hills: [["#dfae9c", "#efcdbf"], ["#cfa997", "#e7cdbd"], ["#dcc7ae", G.dusk]],
    life: (<>
      <Pine x={190} y={98} s={0.8} fill="#a58d7a" depth="mid" /><Pine x={222} y={102} s={0.64} fill="#b39a86" depth="mid" />
      <Oak x={1270} y={206} s={1} fill="#9c9276" depth="mid" /><Fence x={1080} y={216} posts={6} s={0.9} />
      <RoundTree x={90} y={306} s={1.1} fill="#a3a384" depth="near" /><Flowers x={210} y={326} s={1.3} />
    </>),
  },
  faq: {
    from: G.dusk, to: G.sage, turn: true, shape: 1, hills: [["#c4c3a4", "#ddd9c4"], ["#a0b08f", "#cdd5bf"], ["#b3c2a3", G.sage]],
    life: (<>
      <RoundTree x={1240} y={92} s={0.75} fill="#98a582" depth="mid" /><Cottage x={1150} y={106} s={0.62} />
      <Pine x={150} y={210} s={1} fill="#7a9175" depth="mid" /><Pine x={190} y={214} s={0.8} fill="#889d82" depth="mid" />
      <Oak x={1350} y={308} s={1.1} fill="#869b7a" depth="near" />
    </>),
  },
  join: {
    from: G.sage, to: G.wood, hills: [["#94a98e", "#b8c6ae"], ["#55735f", "#5f7c68"], ["#2b4535", G.wood]],
    life: (<>
      {[90, 150, 1200, 1262, 1330].map((x, i) => <Pine key={x} x={x} y={100 + (i % 2) * 8} s={0.8} fill="#6f8b72" depth="mid" />)}
      <Cottage x={300} y={222} s={0.8} roof="#6c4c3e" />
      {[50, 120, 190, 1190, 1270, 1350, 1420].map((x, i) => <Pine key={x} x={x} y={222 + (i % 3) * 6} s={1.2} fill={i % 2 ? "#395845" : "#42634d"} depth="mid" />)}
    </>),
  },
} satisfies Record<string, Land>;

const CRESTS: Pt[][] = [
  [[-20, 92], [180, 82], [420, 122], [700, 136], [980, 110], [1240, 78], [1460, 96]],
  [[-20, 206], [200, 190], [460, 214], [740, 250], [1000, 232], [1240, 196], [1460, 190]],
  [[-20, 300], [240, 292], [520, 330], [800, 344], [1080, 318], [1300, 290], [1460, 286]],
];

/* Heights for the middle three points of each hill; the sides, where things stand, stay put. */
const SHAPES: Record<0 | 1 | 2, [number, number, number][] | null> = {
  0: null,
  1: [[70, 34, 66], [196, 158, 190], [306, 276, 300]],
  2: [[128, 70, 120], [232, 262, 206], [296, 338, 346]],
};

export function Rise({ to }: { to: keyof typeof LANDS }) {
  const land: Land = LANDS[to];
  return (
    <div className={styles.rise} style={{ background: `linear-gradient(${land.from} 40%, ${land.to} 60%)` }} aria-hidden="true">
      <svg viewBox="0 0 1440 440" preserveAspectRatio="xMidYMax slice" focusable="false">
        <defs>
          {land.hills.map(([top, foot], i) => (
            <linearGradient key={i} id={`rise-${to}-${i}`} gradientUnits="userSpaceOnUse" x1="0" y1={78 + i * 106} x2="0" y2={i === 2 ? 430 : 230 + i * 106}>
              <stop offset="0" stopColor={top} />
              <stop offset="1" stopColor={foot} />
            </linearGradient>
          ))}
        </defs>
        <rect width="1440" height="440" fill={land.from} />
        {land.hills.map((_, i) => {
          const mid = SHAPES[land.shape ?? 0]?.[i];
          const rolled = CRESTS[i].map(([x, y], j) => [x, mid && j > 1 && j < 5 ? mid[j - 2] : y] as Pt);
          const crest = land.turn ? rolled.map(([x, y]) => [1440 - x, y] as Pt).reverse() : rolled;
          return (
            <g key={i}>
              <path d={`${through(crest)}L1460 460L-20 460Z`} fill={`url(#rise-${to}-${i})`} />
              <path d={through(crest)} fill="none" stroke="#fff3cf" strokeOpacity="0.55" strokeWidth={2 + i} />
            </g>
          );
        })}
        {land.life}
      </svg>
    </div>
  );
}
