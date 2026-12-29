/*
  How the walk is filmed. This is the file to change to film it differently.
  Metres, with y up and the walk going towards -z; `along` is how far down
  the road, counted from its start.
*/
export const FILM = {
  /** Field of view, top to bottom, in degrees. Tall screens see a little more. */
  lens: 40,
  lensTall: 50,
  /** Where you come out of the clouds: high over the start of the road, looking up at the sky. */
  sky: { height: 74, back: 34, pitch: 24 },
  /** Where the two explorers start and stop. */
  start: 35,
  stop: 71.2,
  /** How far behind them the camera walks, how high, and how far past them it looks. */
  behind: 6.6,
  height: 3.1,
  ahead: 7,
  /** Share of the walk after which the camera rises to take in the signpost. */
  rise: 0.66,
  /** The last frame: camera and the point it looks at, for wide and tall screens. */
  arrive: { from: [-1.1, 4.9, 11.6], look: [-0.9, 1.15, -3] },
  arriveTall: { from: [0.8, 5.4, 11.8], look: [1.62, 2.6, -3] },
} as const;

/** The page's own colours at the foot of the last frame, so the land carries on below it. */
export const JOIN = { ground: "#dfe9cf", verge: "#cfb47a", road: "#f7ebc8" } as const;
