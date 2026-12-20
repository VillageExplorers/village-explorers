import { gsap } from "gsap";
import type { Wind } from "./wind";

/*
  The hero's wind (components/explore/HeroLandscape.tsx), driven by the shared
  breeze in ./wind.ts.

  Trees: the trunk bends very slightly from the ground, the canopy sways from
  where it meets the trunk, and each mass of foliage moves on its own. Taller
  trees move more slowly, distant ones move less, and smaller parts respond
  faster than the trunk. Every part has its own rhythm, so nothing moves in
  step. Grasses and flowers bend from the root.

  Leaves: now and then a single leaf drifts through the valleys, carried by
  the same breeze, tumbling, rising and falling. More come in a gust; never
  more than three at once.

  Called inside PageMotion's reduced-motion check. Pauses while the hero is
  off screen. Returns a cleanup.
*/

type Part = { set: (v: number) => void; angle: number; amp: number; freq: number; phase: number; k: number };

const DEPTH = { far: 0.45, mid: 0.75, near: 1 } as const;
const LEAF_COLOURS = ["var(--ve-forest)", "var(--ve-sage)", "var(--ve-honey)", "var(--ve-clay)"];
const rand = gsap.utils.random;

export function heroWind(hero: HTMLElement, wind: Wind): () => void {
  const q = gsap.utils.selector(hero);
  const heroBox = hero.getBoundingClientRect();
  const TAU = Math.PI * 2;

  /* ---------- trees ---------- */
  type Tree = { x: number; trunk?: Part; canopy?: Part; clumps: Part[] };
  const part = (el: Element | null, origin: string, amp: number, freq: number, k: number): Part | undefined => {
    if (!el) return undefined;
    gsap.set(el, { transformOrigin: origin });
    return { set: gsap.quickSetter(el, "rotation", "deg") as (v: number) => void, angle: 0, amp, freq: freq * rand(0.85, 1.15), phase: rand(0, TAU), k };
  };
  const trees: Tree[] = q<SVGGElement>("[data-wind-tree]").map((el) => {
    const depth = DEPTH[(el.dataset.depth as keyof typeof DEPTH) || "mid"] ?? 0.75;
    const h = parseFloat(el.dataset.h || "80");
    const r = el.getBoundingClientRect();
    const base = 0.16 + 11 / h; // taller trees sway more slowly
    return {
      x: (r.left + r.width / 2 - heroBox.left) / Math.max(1, heroBox.width),
      trunk: part(el.querySelector("[data-trunk]"), "50% 100%", (0.5 + h / 180) * depth, base, 1.1),
      canopy: part(el.querySelector("[data-canopy]"), "50% 92%", 2 * depth, base * 1.7, 2.8),
      clumps: [...el.querySelectorAll("[data-clump]")].map((c) => part(c, "50% 75%", 2.6 * depth, base * rand(2.6, 3.6), 6)!),
    };
  });
  const grasses: (Part & { x: number })[] = q<SVGGElement>("[data-grass]").map((el) => {
    const r = el.getBoundingClientRect();
    return { ...part(el, "50% 100%", 9, rand(0.9, 1.5), 8)!, x: (r.left - heroBox.left) / Math.max(1, heroBox.width) };
  });

  const move = (p: Part | undefined, target: number, dt: number) => {
    if (!p) return;
    p.angle += (target - p.angle) * (1 - Math.exp(-dt * p.k));
    p.set(p.angle);
  };

  /* ---------- leaves ---------- */
  const layer = q<HTMLElement>("[data-wind-leaves]")[0];
  const leafClass = layer?.dataset.leafClass || "";
  type Leaf = { el: HTMLElement; x: number; y: number; y0: number; drift: number; rot: number; spin: number; flip: number; bob: number; phase: number; scale: number };
  const leaves: Leaf[] = [];
  const maxLeaves = window.matchMedia("(max-width: 40rem)").matches ? 2 : 3;
  const spawn = () => {
    if (!layer) return;
    const far = Math.random() < 0.6;
    const size = far ? rand(8, 11) : rand(12, 16);
    const el = document.createElement("div");
    el.className = leafClass;
    el.style.width = `${size * 0.55}px`;
    el.style.height = `${size}px`;
    el.style.opacity = far ? "0.55" : "0.85";
    el.innerHTML = `<svg viewBox="-10 -38 20 40" width="100%" height="100%" aria-hidden="true"><path d="M0 0C-9 -10 -9 -26 0 -36C9 -26 9 -10 0 0Z" fill="${LEAF_COLOURS[Math.floor(Math.random() * LEAF_COLOURS.length)]}"/><path d="M0 -2V-32" stroke="#f7f3e8" stroke-width="1.4" stroke-linecap="round" opacity="0.6"/></svg>`;
    layer.appendChild(el);
    const y0 = layer.clientHeight * rand(0.18, 0.55);
    leaves.push({ el, x: -24, y: y0, y0, drift: 0, rot: rand(0, 360), spin: rand(40, 140) * (Math.random() < 0.5 ? -1 : 1), flip: rand(0, TAU), bob: rand(8, 22), phase: rand(0, TAU), scale: far ? 0.6 : 1 });
  };

  /* ---------- one tick for everything ---------- */
  let visible = true;
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(hero);
  let last = gsap.ticker.time;
  const tick = (t: number) => {
    const dt = Math.min(0.1, t - last);
    last = t;
    if (!visible) return;

    for (const tree of trees) {
      const w = wind.at(t, tree.x);
      const tr = tree.trunk, cn = tree.canopy;
      if (tr) move(tr, tr.amp * w * (0.85 + 0.35 * Math.sin(TAU * tr.freq * t + tr.phase)), dt);
      if (cn) move(cn, cn.amp * w * (0.55 + 0.5 * Math.sin(TAU * cn.freq * t + cn.phase)) + cn.amp * 0.12 * Math.sin(TAU * cn.freq * 1.37 * t), dt);
      for (const c of tree.clumps) move(c, c.amp * w * Math.sin(TAU * c.freq * t + c.phase), dt);
    }
    for (const g of grasses) {
      const w = wind.at(t, g.x);
      move(g, g.amp * w * (0.7 + 0.45 * Math.sin(TAU * g.freq * t + g.phase)), dt);
    }

    if (layer) {
      const w = wind.at(t, 0.3);
      if (leaves.length < maxLeaves && Math.random() < dt * (0.05 + 0.4 * Math.max(0, w - 0.32))) spawn();
      const W = layer.clientWidth, H = layer.clientHeight;
      for (let i = leaves.length - 1; i >= 0; i--) {
        const l = leaves[i];
        const lw = wind.at(t, l.x / Math.max(1, W));
        l.x += dt * (16 + 70 * lw) * l.scale;
        l.drift += dt * (6 - lw * 16) * l.scale; // falls in a lull, lifts in a gust
        l.y = l.y0 + l.drift + l.bob * Math.sin(t * 1.3 + l.phase) * l.scale;
        l.rot += dt * l.spin * (0.5 + lw);
        l.flip += dt * (1.2 + 2 * lw);
        l.el.style.transform = `translate3d(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px, 0) rotate(${l.rot.toFixed(1)}deg) scaleX(${Math.cos(l.flip).toFixed(2)})`;
        if (l.x > W + 30 || l.y > H + 30 || l.y < -40) {
          l.el.remove();
          leaves.splice(i, 1);
        }
      }
    }
  };
  gsap.ticker.add(tick);

  return () => {
    gsap.ticker.remove(tick);
    io.disconnect();
    leaves.forEach((l) => l.el.remove());
  };
}
