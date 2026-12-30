import type { Pt } from "./curves";

/*
  The valley the clouds open onto, as numbers: a 1440 x 760 drawing anchored
  to the bottom of the hero. Kept apart from the drawing (Valley.tsx) because
  the leaf has to follow the same road (journeyMap.ts).
*/
export const VALLEY = { w: 1440, h: 760 } as const;

/** The road, walked downhill: x, y and width, grouped by the hill it lies on. */
export const ROAD: { hill: number; pts: [number, number, number][] }[] = [
  { hill: 3, pts: [[1046, 244, 2.5], [1022, 272, 4], [986, 298, 6], [958, 326, 8], [930, 352, 10], [880, 378, 12], [820, 420, 13]] },
  { hill: 4, pts: [[872, 384, 12], [800, 404, 14], [742, 430, 17], [738, 460, 20], [790, 488, 23], [850, 516, 25], [900, 560, 26]] },
  { hill: 5, pts: [[846, 512, 25], [912, 524, 27], [972, 542, 29], [1006, 566, 31], [1000, 594, 34], [970, 622, 36]] },
  { hill: 7, pts: [[976, 594, 34], [928, 634, 40], [850, 670, 43], [768, 700, 44], [716, 732, 44], [704, 768, 44]] },
];

/** The crossroads by the signpost: one road off to each side. */
export const FORKS: [number, number, number][][] = [
  [[838, 678, 34], [726, 668, 28], [600, 640, 23], [470, 618, 18], [330, 606, 13], [250, 590, 9]],
  [[900, 648, 34], [1010, 664, 28], [1140, 640, 23], [1260, 614, 17], [1352, 600, 11]],
];

/** The middle of the road as it is seen, without the ends tucked behind the next hill. */
export const ROAD_LINE: Pt[] = [
  [1046, 244], [1022, 272], [986, 298], [958, 326], [930, 352], [880, 378], [800, 404], [742, 430], [738, 460], [790, 488], [850, 512],
  [912, 524], [972, 542], [1006, 566], [998, 594], [928, 634], [850, 670], [768, 700], [716, 732], [704, 760],
];
