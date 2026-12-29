/*
  Smooth curves through a list of values over time: they never overshoot,
  slow down where the values rest, and never change speed with a jolt.
*/
export function track(keys: { t: number; v: number[] }[]) {
  const n = keys.length, dims = keys[0].v.length;
  const slope = keys.map(() => new Array<number>(dims).fill(0));
  for (let d = 0; d < dims; d++) {
    const step = Array.from({ length: n - 1 }, (_, i) => (keys[i + 1].v[d] - keys[i].v[d]) / Math.max(1e-6, keys[i + 1].t - keys[i].t));
    for (let i = 1; i < n - 1; i++) {
      const a = step[i - 1], b = step[i];
      if (a * b <= 0) continue;
      const ha = keys[i].t - keys[i - 1].t, hb = keys[i + 1].t - keys[i].t;
      const wa = 2 * hb + ha, wb = hb + 2 * ha;
      slope[i][d] = (wa + wb) / (wa / a + wb / b);
    }
  }
  let last = 0;
  return (t: number, out: number[]) => {
    let i = last;
    while (i > 0 && t < keys[i].t) i--;
    while (i < n - 2 && t > keys[i + 1].t) i++;
    last = i;
    const h = keys[i + 1].t - keys[i].t, u = Math.min(1, Math.max(0, (t - keys[i].t) / h));
    const u2 = u * u, u3 = u2 * u;
    for (let d = 0; d < dims; d++)
      out[d] = (2 * u3 - 3 * u2 + 1) * keys[i].v[d] + (u3 - 2 * u2 + u) * h * slope[i][d] + (3 * u2 - 2 * u3) * keys[i + 1].v[d] + (u3 - u2) * h * slope[i + 1][d];
    return out;
  };
}
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (v: number) => v * v * (3 - 2 * v);
/** 0 before a, 1 after b, eased between. */
export const ramp = (v: number, a: number, b: number) => smooth(clamp((v - a) / (b - a)));

/**
 * Moves a value to a goal the way a heavy camera head would: it gathers speed
 * and slows down, and never overshoots. `time` is about how long it takes.
 */
export function glide(value: number, goal: number, speed: number, time: number, dt: number): [value: number, speed: number] {
  const w = 2 / time, x = w * dt, k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const gap = value - goal, push = (speed + w * gap) * dt;
  return [goal + (gap + push) * k, (speed - w * push) * k];
}
