/*
  The camera on the walk to the signpost, as numbers. This is the file to
  change to film it differently: how far you walk, how closely the camera
  follows, how high it flies.

  Distances are in camera heights: the ground falls away from the horizon by
  `lens / distance`, in stage heights.
*/
export const CAMERA = {
  /** Where the horizon sits in the window, from the top. */
  horizon: 0.5,
  lens: 0.84,
  /** How far ahead of the camera the walkers are. */
  lead: 2,
  /** Where the rise ends, and how far the camera travels: just over the top. */
  rise: 9,
  travel: 8.1,
  /** Share of the walk after which the walkers go on ahead, down to the signpost. */
  ahead: 0.7,
} as const;

/** How far away each hill of the valley is once you have arrived: near hills grow the most. */
export const HILL_DISTANCE = [60, 30, 12, 7, 5.6, 4.6, 3.4] as const;
export const HILL_TRAVEL = 1.7;

/** The road wanders a little on its way over the rise. */
export const roadX = (z: number) => 0.42 * Math.sin(z * 0.62) + 0.16 * Math.sin(z * 1.37 + 1);
export const ROAD_WIDTH = 0.92;

export type RoadsideKind = "oak" | "young" | "pine" | "grass" | "flowers" | "post";
/**
 * The right side stays open past z 5.5, so nothing stands in front of the signpost
 * for the last third of the walk. x is measured from the middle of the road, z along it, h is the height.
 * Farthest first.
 */
export const ROADSIDE: { kind: RoadsideKind; x: number; z: number; h: number }[] = [
  { kind: "young", x: -2.5, z: 8.7, h: 1.5 },
  { kind: "flowers", x: -1.5, z: 8.4, h: 0.2 },
  { kind: "grass", x: -0.85, z: 7.7, h: 0.24 },
  { kind: "flowers", x: -1.2, z: 6.8, h: 0.24 },
  { kind: "oak", x: -2.3, z: 6.1, h: 2 },
  { kind: "pine", x: 2.7, z: 5.5, h: 1.8 },
  { kind: "post", x: 1.15, z: 5.2, h: 0.5 },
  { kind: "flowers", x: -0.95, z: 5, h: 0.22 },
  { kind: "young", x: 2.2, z: 4.6, h: 1.6 },
  { kind: "post", x: 1.15, z: 4.3, h: 0.5 },
  { kind: "grass", x: -1.5, z: 4.2, h: 0.28 },
  { kind: "flowers", x: 1, z: 3.9, h: 0.22 },
  { kind: "pine", x: -2.1, z: 3.5, h: 1.8 },
  { kind: "post", x: 1.15, z: 3.4, h: 0.5 },
  { kind: "grass", x: 1.35, z: 3.1, h: 0.26 },
  { kind: "flowers", x: -1, z: 2.7, h: 0.22 },
  { kind: "grass", x: -1.45, z: 2.1, h: 0.24 },
  { kind: "flowers", x: 1.3, z: 1.9, h: 0.22 },
];
/** How tall each drawing is in its own units, to scale it to `h`. */
export const DRAWN: Record<RoadsideKind, number> = { oak: 110, young: 110, pine: 82, grass: 25, flowers: 15, post: 46 };
