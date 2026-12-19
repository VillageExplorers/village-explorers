/*
  One gentle breeze for the whole hero. Trees, foliage, drifting leaves and
  clouds all read the same wind, so they move together without moving in
  step: a steady, slowly wandering breeze, with an occasional gust that rolls
  across the landscape from left to right and then settles back into calm.

  wind.at(t, x) gives the strength (about 0.2 when calm, up to ~1.1 in a gust)
  at time t (seconds) and horizontal position x (0 = left edge, 1 = right).
*/
export type Wind = { at: (t: number, x?: number) => number };

type Gust = { start: number; peak: number; rise: number; fall: number };

export function createWind(): Wind {
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const gusts: Gust[] = [];
  let next = rand(5, 9); // the first gust arrives soon after the sunrise begins

  const breeze = (t: number) => 0.3 + 0.09 * Math.sin(0.13 * t + 1.3) + 0.06 * Math.sin(0.31 * t + 0.4) + 0.035 * Math.sin(0.73 * t + 2.1);

  const gust = (t: number) => {
    let g = 0;
    for (const { start, peak, rise, fall } of gusts) {
      const u = t - start;
      if (u <= 0 || u > rise + fall * 3) continue;
      // Swell in smoothly, ease out slowly.
      if (u < rise) { const k = u / rise; g += peak * k * k * (3 - 2 * k); }
      else g += peak * Math.exp(-(u - rise) / fall);
    }
    return g;
  };

  return {
    at(t, x = 0.5) {
      // Plan gusts a little ahead, at irregular intervals, and forget old ones.
      while (next < t + 3) {
        gusts.push({ start: next, peak: rand(0.3, 0.7), rise: rand(1.2, 2.4), fall: rand(1.8, 3.6) });
        next += rand(7, 17);
      }
      while (gusts.length && gusts[0].start + 20 < t) gusts.shift();
      // The wind reaches the right side of the scene a moment after the left.
      const tt = t - x * 1.4;
      return breeze(tt) + gust(tt);
    },
  };
}
