/*
  How the walk is filmed. This is the file to change to film it differently.

  Story time runs with the scroll. A whole number is a stop: 0 the signpost,
  then one for each section of the page, in the page's order. A section is
  read from n to n + HOLD; the rest of the way to n + 1 is the walk to the
  next. -2 to -1 is the fall through the clouds, -1 to 0 the walk to the
  signpost. Distances are metres; `ahead` is how far along the road.
*/
export const HOLD = 0.2;
export type Point = [x: number, up: number, ahead: number];
/** A place the camera closes in on until it fills the window; defined in stops.ts. */
export type Stop = "arrive" | "shelf" | "blanket" | "journal" | "card" | "notebook" | "phone" | "billboard" | "members" | "questions" | "lantern";
/** The section of the page read at each stop. */
export const SECTIONS: { id: string; stop: Stop }[] = [
  { id: "welcome", stop: "arrive" },
  { id: "sample-activity", stop: "shelf" },
  { id: "philosophy", stop: "blanket" },
  { id: "week", stop: "journal" },
  { id: "table", stop: "card" },
  { id: "how-it-works", stop: "notebook" },
  { id: "inside", stop: "phone" },
  { id: "founders", stop: "billboard" },
  { id: "memberships", stop: "members" },
  { id: "faq", stop: "questions" },
  { id: "join", stop: "lantern" },
];

export type Shot =
  /** Behind the two explorers: how far back, how high, how far ahead it looks. */
  | { t: number; follow: number; back?: number; high?: number; ahead?: number; up?: number; /** Metres to the side of the road. */ side?: number }
  /** Standing somewhere, looking at something. Heights are above the ground there. */
  | { t: number; from: Point; to: Point }
  | { t: number; stop: Stop };

/** Where the explorers are on the road at each moment. */
export const WALKERS: [t: number, ahead: number][] = [
  [-1.4, -38], [-1, -37], [-0.75, -27], [-0.5, -17.5], [-0.25, -8.5], [0, -1.6], [HOLD, -1.6],
  [0.42, 11], [0.58, 23], [0.7, 28.6], [0.9, 32.8], [1, 33.6], [1 + HOLD, 33.6], [1.42, 38.5], [1.7, 48.5], [2, 50], [2 + HOLD, 50],
  [2.6, 58], [2.78, 61], [3 + HOLD, 61], [3.45, 66], [3.7, 73], [4 + HOLD, 76], [4.6, 85], [5 + HOLD, 87],
  [5.4, 89.5], [5.72, 93.5], [6 + HOLD, 93.5], [6.5, 102.5], [6.8, 109], [7 + HOLD, 112],
  [7.5, 120], [7.8, 131], [8, 138], [9 + HOLD, 139], [9.5, 144.5], [9.8, 149], [10 + HOLD, 149.4],
];

export const SHOTS: Shot[] = [
  { t: -1, follow: -37 },
  { t: -0.75, follow: -27 },
  { t: -0.5, follow: -17.5 },
  { t: -0.28, follow: -9.5, back: 7.4, high: 3.3 },
  { t: 0, stop: "arrive" }, { t: HOLD, stop: "arrive" },

  // On to the house, in at the front door, and round to the shelf.
  { t: 0.42, follow: 10, back: 7.4, high: 3 },
  { t: 0.58, from: [0.3, 2.3, 15.5], to: [0, 1.6, 30] },
  { t: 0.72, from: [0, 1.75, 22.6], to: [-0.2, 1.45, 34] },
  { t: 0.82, from: [0.3, 1.62, 27.6], to: [-2.4, 1.4, 34] },
  { t: 0.91, from: [1.5, 1.6, 30.2], to: [-3.6, 1.38, 31.8] },
  { t: 1, stop: "shelf" }, { t: 1 + HOLD, stop: "shelf" },

  // Out at the back door into the garden, down to the blanket.
  { t: 1.33, from: [0.9, 1.62, 31], to: [0, 1.4, 41] },
  { t: 1.47, from: [0, 1.72, 34.8], to: [0, 1.6, 50] },
  { t: 1.62, from: [0.3, 2.3, 38.6], to: [-1.8, 1, 49] },
  { t: 1.8, from: [-2.4, 3.1, 41.6], to: [-4.4, 0, 45.4] },
  { t: 2, stop: "blanket" }, { t: 2 + HOLD, stop: "blanket" },

  // Back to the road, and over a shoulder into the journal.
  { t: 2.3, from: [-2.8, 3.4, 43], to: [-2.4, 0.3, 50] },
  { t: 2.42, from: [-1.6, 3.1, 46.6], to: [-0.6, 0.9, 58] },
  { t: 2.62, follow: 58.6, back: 5.2, high: 2.5, ahead: 5 },
  { t: 2.82, follow: 61, back: 1.9, high: 2.2, ahead: 0.6, up: 1.25, side: -1.3 },
  { t: 2.91, follow: 61, back: 0.62, high: 1.98, ahead: 0.5, up: 1.12, side: -1.35 },
  { t: 3, stop: "journal" }, { t: 3 + HOLD, stop: "journal" },

  // Look right: the campfire.
  { t: 3.25, follow: 61, back: 0.75, high: 2.02, ahead: 0.6, up: 1.15, side: -0.75 },
  { t: 3.3, follow: 61.4, back: 2.6, high: 2.25, ahead: 3, up: 1.3, side: -0.8 },
  { t: 3.36, follow: 63.2, back: 4.6, high: 2.3, ahead: 6 },
  { t: 3.56, from: [0.6, 2.2, 63.4], to: [9.4, 0.8, 73.4] },
  { t: 3.78, from: [5.6, 1.9, 68.6], to: [11.4, 0.7, 73.2] },
  { t: 4, stop: "card" }, { t: 4 + HOLD, stop: "card" },

  // And left, over the road, to someone writing.
  { t: 4.36, from: [5.4, 1.9, 69.4], to: [9.6, 0.9, 75] },
  { t: 4.56, from: [1.2, 2.2, 71.6], to: [-6.2, 0.9, 79] },
  { t: 4.72, from: [-4.4, 1.7, 76], to: [-7.4, 0.85, 78.5] },
  // Round behind them, to read it the way they write it.
  { t: 4.84, from: [-7.2, 1.7, 76.9], to: [-7.25, 0.8, 78.4] },
  { t: 4.92, from: [-7.95, 1.62, 77.85], to: [-7.13, 0.68, 78.35] },
  { t: 5, stop: "notebook" }, { t: 5 + HOLD, stop: "notebook" },

  // Back to the explorers: the phone this time.
  { t: 5.23, from: [-7.95, 1.66, 77.85], to: [-7.13, 0.68, 78.35] },
  { t: 5.31, from: [-6.9, 1.9, 76.7], to: [-6.6, 0.95, 79] },
  { t: 5.45, from: [-1.4, 2.5, 80.6], to: [0.9, 1, 90] },
  { t: 5.62, follow: 91.6, back: 4.6, high: 2.4, ahead: 5, side: -0.5 },
  { t: 5.83, follow: 93.5, back: 1.7, high: 2.2, ahead: 0.6, up: 1.3, side: -1.6 },
  { t: 5.92, follow: 93.5, back: 0.62, high: 1.98, ahead: 0.5, up: 1.12, side: -1.5 },
  { t: 6, stop: "phone" }, { t: 6 + HOLD, stop: "phone" },

  // Look up.
  { t: 6.25, follow: 93.5, back: 0.75, high: 2.02, ahead: 0.6, up: 1.2, side: -0.75 },
  { t: 6.31, follow: 94.2, back: 2.8, high: 2.25, ahead: 3, up: 1.5, side: -0.85 },
  { t: 6.4, follow: 98, back: 6.4, high: 1.9, ahead: 8, up: 2 },
  { t: 6.62, from: [-0.6, 1.5, 96.2], to: [6.2, 3.7, 108] },
  { t: 6.82, from: [2.4, 2, 99], to: [7.3, 4.2, 108] },
  { t: 7, stop: "billboard" }, { t: 7 + HOLD, stop: "billboard" },

  // In at the village gate, to the notice board.
  { t: 7.38, from: [1.8, 2.6, 103.6], to: [0.4, 1.8, 121] },
  { t: 7.58, from: [0.6, 2.2, 113.4], to: [-0.8, 1.7, 130] },
  { t: 7.76, from: [-0.4, 1.9, 121.6], to: [-5, 1.5, 131.6] },
  { t: 7.88, from: [-2.6, 1.8, 126.2], to: [-7, 1.65, 132] },
  { t: 8, stop: "members" }, { t: 8 + HOLD, stop: "members" },
  { t: 8.6, from: [-3.9, 1.8, 126.6], to: [-6.2, 1.65, 132] },
  { t: 9, stop: "questions" }, { t: 9 + HOLD, stop: "questions" },

  // Home, by lantern light.
  { t: 9.42, from: [-2.4, 2.4, 128.4], to: [0.4, 1.6, 146] },
  { t: 9.7, from: [-0.4, 2.5, 137.8], to: [0.6, 1.6, 151] },
  { t: 10, stop: "lantern" }, { t: 10 + HOLD, stop: "lantern" },
];

export const FOLLOW = { back: 6.6, high: 3.1, ahead: 7, up: 0.95 } as const;
/** On a phone the camera walks close behind them, as in a game. */
export const FOLLOW_TALL = { back: 4.7, high: 2.35, ahead: 7, up: 1.35 } as const;
export const FILM = {
  /** Field of view, top to bottom, in degrees. Tall screens see a little more. */
  lens: 40,
  lensTall: 60,
  /** Where you come out of the clouds: high over the start of the road, looking up at the sky. */
  sky: { height: 74, back: 34, pitch: 24 },
  /** The signpost, for wide and tall screens. */
  arrive: { from: [-1.1, 4.9, 11.6], look: [-0.9, 1.15, -3] },
  arriveTall: { from: [0.8, 5.4, 11.8], look: [1.62, 2.6, -3] },
  /** Seconds the camera takes to settle after the scroll. Longer is smoother and lazier. */
  settle: 0.6,
} as const;

/* ---------- one day, from sunrise to lantern light ---------- */
export type Hour = { t: number; sun: string; sunlight: number; sky: string; earth: string; fill: number; haze: string; lamps: number; day: number };
export const DAY: Hour[] = [
  { t: -2, sun: "#ffe7b8", sunlight: 2.5, sky: "#eaf3ff", earth: "#a9bf80", fill: 1.75, haze: "#cfdcd6", lamps: 0, day: 1 },
  { t: 2, sun: "#fff0cf", sunlight: 2.65, sky: "#eef6ff", earth: "#b2c587", fill: 1.75, haze: "#cfe0dd", lamps: 0, day: 1 },
  { t: 3, sun: "#fff3d6", sunlight: 2.6, sky: "#f0f6ff", earth: "#b9c98a", fill: 1.75, haze: "#d6e2d8", lamps: 0, day: 1 },
  { t: 4, sun: "#ffd793", sunlight: 2.6, sky: "#f9ecd6", earth: "#c4b878", fill: 1.45, haze: "#f0dfb8", lamps: 0.15, day: 0.9 },
  { t: 5, sun: "#ffcb85", sunlight: 2.45, sky: "#f8e4cc", earth: "#c2ad74", fill: 1.35, haze: "#f1d7ae", lamps: 0.25, day: 0.8 },
  { t: 6, sun: "#ffbb7c", sunlight: 2.1, sky: "#f3d9cc", earth: "#ad9b72", fill: 1.25, haze: "#eccab0", lamps: 0.45, day: 0.7 },
  { t: 7, sun: "#ffab85", sunlight: 1.7, sky: "#e8cdd2", earth: "#97886f", fill: 1.2, haze: "#dfb9ae", lamps: 0.7, day: 0.5 },
  { t: 8, sun: "#e9a08f", sunlight: 1.05, sky: "#c3bcd4", earth: "#7d7868", fill: 1.15, haze: "#b59fae", lamps: 0.9, day: 0.3 },
  { t: 9, sun: "#b9b4d8", sunlight: 0.75, sky: "#93a3cc", earth: "#5d6660", fill: 1.05, haze: "#7484a0", lamps: 1, day: 0.1 },
  { t: 10, sun: "#a9bfe6", sunlight: 0.7, sky: "#7f97c4", earth: "#43544c", fill: 0.85, haze: "#3e5468", lamps: 1.1, day: 0 },
];
