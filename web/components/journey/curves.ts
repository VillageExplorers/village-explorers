/* Small curve helpers shared by the drawings and the path. No DOM. */
export type Pt = [number, number];
const n = (v: number) => +v.toFixed(1);

export const cubic = (a: Pt, b: Pt, c: Pt) => `C${n(a[0])} ${n(a[1])} ${n(b[0])} ${n(b[1])} ${n(c[0])} ${n(c[1])}`;

/** A smooth curve through every point (Catmull-Rom as cubics). `join` continues an open path. */
export function through(pts: Pt[], join = false): string {
  let d = `${join ? "L" : "M"}${n(pts[0][0])} ${n(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    d += cubic([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6], p2);
  }
  return d;
}

/** A road seen in perspective: a filled shape along [x, y, width] points. */
export function ribbon(pts: [number, number, number][], extra = 0): string {
  const sides = pts.map(([x, y, w], i) => {
    const a = pts[i - 1] ?? pts[i], b = pts[i + 1] ?? pts[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const h = w / 2 + extra;
    // Seen from low down, a road keeps its width across the view but flattens along it.
    const nx = (-dy / len) * h, ny = (dx / len) * h * 0.55;
    return { l: [x + nx, y + ny] as Pt, r: [x - nx, y - ny] as Pt };
  });
  return through(sides.map((s) => s.l)) + through(sides.map((s) => s.r).reverse(), true) + "Z";
}
