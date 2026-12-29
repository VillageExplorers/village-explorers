import * as THREE from "three";
import type { Paint } from "./paint";

/* The ground, the roads over it, and how high it is at any point. Three.js axes: the walk goes towards -z. */
export type Line = [x: number, ahead: number][];
export type GroundData = { xs: number[]; ys: number[]; heights: string };

export function createGround(data: GroundData, road: Line, sides: Line[], paint: Paint) {
  const { xs, ys } = data, nx = xs.length, ny = ys.length;
  const raw = Uint8Array.from(atob(data.heights), (c) => c.charCodeAt(0));
  const heights = new Int16Array(raw.buffer);
  const cell = (list: number[], v: number) => {
    let lo = 0, hi = list.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (list[m] <= v) lo = m;
      else hi = m;
    }
    return lo;
  };
  /** Height of the ground, exactly as its triangles have it. */
  const height = (x: number, z: number) => {
    const y = -z, i = cell(xs, x), j = cell(ys, y);
    const u = Math.min(1, Math.max(0, (x - xs[i]) / (xs[i + 1] - xs[i]))), v = Math.min(1, Math.max(0, (y - ys[j]) / (ys[j + 1] - ys[j])));
    const a = heights[j * nx + i], b = heights[j * nx + i + 1], c = heights[(j + 1) * nx + i], d = heights[(j + 1) * nx + i + 1];
    return (u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v) / 100;
  };

  // How far a point is from the nearest road, by looking only at road close by.
  const buckets = new Map<number, Line>();
  for (const line of [road, ...sides]) for (const p of line) {
    const k = Math.floor(p[1] / 8);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k)!.push(p);
  }
  const offRoad = (x: number, z: number) => {
    const k = Math.floor(-z / 8);
    let best = 99;
    for (let q = k - 1; q <= k + 1; q++) for (const [px, py] of buckets.get(q) ?? []) best = Math.min(best, Math.hypot(px - x, py + z));
    return best;
  };

  const pos = new Float32Array(nx * ny * 3), near = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    pos.set([xs[i], heights[k] / 100, -ys[j]], k * 3);
    near[k] = Math.max(0, 1 - (Math.abs(xs[i]) < 48 ? offRoad(xs[i], -ys[j]) : 99) / 4.2);
  }
  const index = new Uint32Array((nx - 1) * (ny - 1) * 6);
  let n = 0;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i;
    index.set([a, a + 1, a + nx + 1, a, a + nx + 1, a + nx], n);
    n += 6;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("aNear", new THREE.BufferAttribute(near, 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeVertexNormals();
  const land = new THREE.Mesh(geometry, paint.ground());
  land.receiveShadow = true;

  /* A road is a ribbon laid on the ground: sand in the middle, trodden earth and grass at its ragged edges. */
  const lanes = [-1, -0.78, -0.4, 0, 0.4, 0.78, 1];
  const ribbon = (line: Line, width: number, taper = 0, order = 1) => {
    const p: number[] = [], uv: number[] = [], ix: number[] = [];
    let along = 0;
    line.forEach(([x, y], i) => {
      const [ax, ay] = line[Math.max(0, i - 1)], [bx, by] = line[Math.min(line.length - 1, i + 1)];
      const l = Math.hypot(bx - ax, by - ay) || 1, dx = (bx - ax) / l, dy = (by - ay) / l;
      if (i) along += Math.hypot(x - line[i - 1][0], y - line[i - 1][1]);
      const half = (width / 2) * (1 - (taper * i) / line.length);
      for (const k of lanes) {
        const px = x - dy * k * half, py = y + dx * k * half;
        // A little crown, so it catches the light.
        p.push(px, height(px, -py) + 0.05 + 0.035 * (1 - k * k), -py);
        uv.push(k, along);
      }
    });
    const m = lanes.length;
    for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < m - 1; k++) {
      const a = i * m + k;
      ix.push(a, a + m, a + m + 1, a, a + m + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, paint.road());
    mesh.receiveShadow = true;
    mesh.renderOrder = order;
    return mesh;
  };
  // The main road stops at the doors of the house and carries on behind it.
  const main = [road.filter(([, y]) => y < 26.4), road.filter(([, y]) => y > 35.6)].map((l) => ribbon(l, 3, 0, 2));
  const group = new THREE.Group();
  group.add(land, ...sides.map((l) => ribbon(l, 2.6, 0.35)), ...main);

  /* Where the road is after so many metres ahead. */
  const at = (ahead: number, out = new THREE.Vector3()) => {
    let lo = 0, hi = road.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (road[m][1] <= ahead) lo = m;
      else hi = m;
    }
    const f = (ahead - road[lo][1]) / Math.max(1e-6, road[hi][1] - road[lo][1]);
    const x = road[lo][0] + (road[hi][0] - road[lo][0]) * f;
    return out.set(x, height(x, -ahead), -ahead);
  };
  return { group, land, height, offRoad, at };
}
export type Ground = ReturnType<typeof createGround>;
