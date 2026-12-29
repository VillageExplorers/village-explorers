import { gsap } from "gsap";
import { planJourney, type Leg, type PageMap } from "./journeyMap";
import { stageValley, type ValleyStage } from "./valley3d/stage";
import { walkScene } from "./walkMotion";

/*
  Draws the path and flies the leaf along it (components/journey/Journey.tsx).

  The page is measured, planJourney() lays the path over it, and each leg
  becomes its own small SVG so lighting one dot never repaints the whole
  page. Scrolling only ever moves a target along the path; the leaf eases
  after it, so a quick flick of the wheel still looks like a flight. Nothing
  here moves the page itself.
*/
type Styles = Readonly<Record<string, string>>;
type Dot = { el: SVGCircleElement; at: number };
type Drawn = Leg & { path: SVGPathElement; bed: SVGPathElement; start: number; length: number; table: number[] };

const NS = "http://www.w3.org/2000/svg";
const make = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/* Small things that come up beside the path once the leaf has gone by. */
const GROWTH = [
  '<path d="M-7 0Q-6 -7 -8 -13M1 0Q0 -9 1 -18M8 0Q7 -6 9 -11" stroke="#6e8c5e" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="-8" cy="-14" r="3.2" fill="#d58b70"/><circle cx="1" cy="-19" r="3.6" fill="#eac66b"/><circle cx="9" cy="-12" r="2.8" fill="#fff8e6"/>',
  '<path d="M-6 0C-7 -8 -9 -14 -13 -19C-8 -15 -5 -9 -3 0ZM-2 0C-2 -10 -1 -18 1 -25C2 -17 2 -8 2 0ZM2 0C4 -8 7 -13 12 -17C8 -12 6 -6 5 0Z" fill="#7f9d6c"/>',
  '<path d="M-3 0C-2.4 -4 -2.4 -7 -2.6 -10H2.6C2.4 -7 2.4 -4 3 0Z" fill="#fff8e6"/><path d="M-11 -9C-11 -17 -5 -21 0 -21S11 -17 11 -9C6 -7 -6 -7 -11 -9Z" fill="#d58b70"/><circle cx="-4" cy="-14" r="1.7" fill="#fff8e6"/><circle cx="4" cy="-16" r="1.4" fill="#fff8e6"/>',
  '<path d="M0 0V-13" stroke="#6e8c5e" stroke-width="2" stroke-linecap="round"/><path d="M0 -10C-8 -10 -11 -15 -11 -20C-5 -20 0 -16 0 -10ZM0 -12C7 -12 10 -17 10 -23C4 -23 0 -18 0 -12Z" fill="#91ad80"/>',
];

function measure(root: HTMLElement, road?: PageMap["hero"]["road"]): PageMap | null {
  const box = root.getBoundingClientRect();
  const hero = root.querySelector<HTMLElement>("[data-hero]");
  const stage = root.querySelector<HTMLElement>("[data-journey-stage]");
  const land = root.querySelector<HTMLElement>("[data-journey-land]");
  const lantern = root.querySelector<HTMLElement>("[data-journey-end]");
  if (!hero || !stage || !land || !lantern) return null;
  const sections = Array.from(root.querySelectorAll<HTMLElement>("section.ve-section")).map((s) => {
    const inner = s.querySelector<HTMLElement>(":scope > .ve-container")!;
    const r = inner.getBoundingClientRect(), cs = getComputedStyle(inner);
    return { id: s.id, top: r.top - box.top, bottom: r.bottom - box.top, left: r.left - box.left + parseFloat(cs.paddingLeft), right: r.right - box.left - parseFloat(cs.paddingRight) };
  });
  const l = lantern.getBoundingClientRect();
  return {
    width: root.clientWidth,
    hero: { height: hero.offsetHeight, stage: stage.offsetHeight, landscape: land.offsetHeight, road },
    sections,
    lantern: [l.left - box.left + l.width / 2, l.top - box.top + 2],
  };
}

export function runJourney(root: HTMLElement, styles: Styles): () => void {
  const layer = root.querySelector<HTMLElement>("[data-journey-path]")!;
  const leaf = root.querySelector<HTMLElement>("[data-journey-leaf]")!;
  const end = root.querySelector<HTMLElement>("[data-journey-end]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  let legs: Drawn[] = [];
  let dots: Dot[] = [];
  let events: { at: number; on: (lit: boolean) => void }[] = [];
  let total = 0, pos = 0, litDots = 0, litEvents = 0, angle = 0;
  let drawn: SVGSVGElement[] = [];
  let nights: [number, number][] = [];
  let heroRun = 0;
  let valley: ValleyStage | null = null;

  /* ---------- draw ---------- */
  const draw = () => {
    const road = valley?.road();
    const map = measure(root, road?.line);
    if (!map) return;
    heroRun = map.hero.height - map.hero.stage;
    // The forest sections, where the leaf needs to be light instead of dark.
    const top = root.getBoundingClientRect().top;
    nights = Array.from(root.querySelectorAll(".ve-ground-forest"), (s) => {
      const r = s.getBoundingClientRect();
      return [r.top - top, r.bottom - top];
    });
    drawn.forEach((el) => el.remove());
    drawn = [];
    legs = [];
    dots = [];
    events = [];
    total = 0;
    const small = map.width < 720;
    const gap = small ? 14 : 19;
    const dark = new Set(Array.from(root.querySelectorAll(".ve-ground-forest"), (s) => s.id));

    // The road itself lies there from the start, edges under sand so legs join cleanly.
    const plan = planJourney(map);
    const [verge, sand] = [styles.verge, styles.sand].map((cls) => {
      const svg = make("svg", { class: `${styles.leg} ${cls}`, width: map.width, height: 1 });
      layer.insertBefore(svg, leaf);
      drawn.push(svg);
      return svg;
    });
    // The road changes with the light on its way down.
    const TONE = { day: ["#cfb47a", "#f7ebc8"], night: ["#243b2d", "#6f8468"] } as const;
    type Tone = keyof typeof TONE;
    let paints = 0;
    const pave = (d: string, cls: string, from: Tone, to: Tone, y0: number, y1: number, side = false) => {
      [verge, sand].forEach((svg, k) => {
        const id = `ve-road-${paints++}`;
        const g = make("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: y0.toFixed(1), y2: y1.toFixed(1) });
        g.append(make("stop", { offset: 0.2, "stop-color": TONE[from][k] }), make("stop", { offset: 0.62, "stop-color": TONE[to][k] }), make("stop", { offset: 1, "stop-color": TONE[to][k] }));
        // Side roads go underneath, so they leave the main road without a seam.
        const path = make("path", { d, class: cls, stroke: `url(#${id})` });
        // The wide stretch out of the 3D valley (taper) covers its first steps.
        if (cls === styles.first && road) path.style.strokeDasharray = "0 40 99999";
        if (side) svg.prepend(g, path);
        else svg.append(g, path);
      });
    };
    // Out of the 3D valley the road is as wide as it stands before you, and settles to its width on the page.
    const narrow = small ? 16 : 42;
    const spread = (at: number, over: number, width: number) => (width - narrow) * (1 - clamp(at / over, 0, 1) ** 1.8) ** 2;
    const taper = (d: string, width: number) => {
      const line = make("path", { d }), over = Math.min(line.getTotalLength() * 0.9, width * 2.6);
      [verge, sand].forEach((svg, k) => {
        const l: string[] = [], r: string[] = [];
        for (let i = 0; i <= 40; i++) {
          const at = (over * i) / 40, p = line.getPointAtLength(at), q = line.getPointAtLength(at + 1), t = Math.hypot(q.x - p.x, q.y - p.y) || 1;
          const extra = spread(at, over, width), half = (narrow + extra) / 2 + (k ? 0 : (small ? 1.5 : 3.5) + extra * 0.08);
          // Square to the window where it leaves the scene, then square to itself.
          const own = Math.min(1, i / 32), nx = (own - 1 - (own * (q.y - p.y)) / t) * half, ny = ((own * (q.x - p.x)) / t) * half;
          l.push(`${(p.x + nx).toFixed(1)} ${(p.y + ny).toFixed(1)}`);
          r.unshift(`${(p.x - nx).toFixed(1)} ${(p.y - ny).toFixed(1)}`);
        }
        svg.append(make("path", { d: `M${l.join("L")}L${r.join("L")}Z`, class: styles.taper }));
      });
    };
    const tone = (id?: string): Tone => (id && dark.has(id) ? "night" : "day");
    let before: Tone = "day", came: Tone = "day";

    plan.forEach((leg, li) => {
      if (leg.kind !== "sky" && leg.kind !== "hill") {
        const after = tone(leg.section);
        came = before;
        pave(leg.d, li === 2 ? styles.first : "", before, after, leg.from, leg.to);
        if (li === 2 && road) taper(leg.d, road.width);
        before = after;
      }
      const svg = make("svg", { class: `${styles.leg} ${styles[leg.kind]}`, width: map.width, height: 1 });
      const bed = make("path", { d: leg.d, class: styles.bed });
      svg.append(bed);
      layer.insertBefore(svg, leaf);
      drawn.push(svg);
      const length = bed.getTotalLength();

      // Scroll-to-path table: 1 px of scroll is mostly 1 px down the page, but
      // a sideways stretch also uses up some scroll, so crossings aren't rushed.
      const N = Math.max(12, Math.round(length / 12));
      const table = [0];
      let prev = bed.getPointAtLength(0);
      for (let i = 1; i <= N; i++) {
        const p = bed.getPointAtLength((length * i) / N);
        table.push(table[i - 1] + Math.max(p.y - prev.y, (length / N) * 0.22));
        prev = p;
      }
      const sum = table[N];
      for (let i = 0; i <= N; i++) table[i] /= sum;

      bed.style.strokeDasharray = `${length} ${length}`;
      bed.style.strokeDashoffset = `${length}`;

      const count = Math.max(1, Math.round(length / gap));
      for (let i = 0; i < count; i++) {
        const l = (length * (i + 0.5)) / count;
        const p = bed.getPointAtLength(l);
        let r = small ? 2.6 : 3.8;
        if (leg.kind === "sky") r *= 0.62 + 0.3 * Math.sin(i * 1.7);
        // Smaller towards the horizon.
        if (leg.kind === "hill") r *= 0.42 + 0.75 * clamp((p.y - leg.from) / (leg.to - leg.from), 0, 1);
        const c = make("circle", { cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: r.toFixed(2), class: styles.dot });
        svg.append(c);
        dots.push({ el: c, at: total + l });
      }

      // Growth beside the path, only where there is open ground.
      if (leg.kind === "cross" || leg.kind === "home" || (leg.kind === "walk" && map.sections[0].left > 60)) {
        const every = small ? 150 : 230;
        for (let k = 0, l = every * 0.6; l < length - 40; k++, l += every) {
          const a = bed.getPointAtLength(l), b = bed.getPointAtLength(l + 2);
          const t = Math.atan2(b.y - a.y, b.x - a.x);
          const side = (k + li) % 2 ? 1 : -1;
          const off = small ? 17 : 27;
          const g = make("g", { transform: `translate(${(a.x - Math.sin(t) * off * side).toFixed(1)} ${(a.y + Math.cos(t) * off * side + 8).toFixed(1)}) scale(${small ? 0.8 : 1.15})` });
          const inner = make("g", { class: styles.growth });
          inner.innerHTML = GROWTH[(k * 2 + li) % GROWTH.length];
          g.append(inner);
          svg.append(g);
          events.push({ at: total + l, on: (lit) => inner.classList.toggle(styles.lit, lit) });
        }
      }

      // The waymarker stands halfway across the clearing.
      if (leg.kind === "cross") {
        const stop = root.querySelector<HTMLElement>(`[data-journey-stop="${leg.section}"]`);
        if (stop) {
          // The sign stands where the side road turns off.
          const fork = leg.fork ?? 0.3;
          const p = bed.getPointAtLength(length * (fork + 0.2));
          if (leg.spur) {
            // It comes round to the door of a small place beside the section.
            const [x, y] = leg.spur;
            const place = root.querySelector<SVGSVGElement>(`[data-journey-place="${leg.section}"]`);
            const a = bed.getPointAtLength(length * fork), b = bed.getPointAtLength(length * fork + 60);
            const k = (y - a.y) * 0.5, len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            const from = a.x > x ? 1 : -1, reach = small ? 26 : 44;
            pave(`M${a.x.toFixed(1)} ${a.y.toFixed(1)}C${(a.x + ((b.x - a.x) / len) * k).toFixed(1)} ${(a.y + ((b.y - a.y) / len) * k).toFixed(1)} ${(x + from * reach * 3).toFixed(1)} ${y.toFixed(1)} ${(x + from * 6).toFixed(1)} ${y.toFixed(1)}`, styles.spur, came, tone(leg.section), a.y, y, true);
            if (place) place.style.transform = `translate(${x.toFixed(1)}px, ${(y - (small ? 5 : 9)).toFixed(1)}px)`;
          }
          // At the edge of the road, where it still comes wide out of the 3D valley.
          const out = li === 2 && road ? spread(length * (fork + 0.2), Math.min(length * 0.9, road.width * 2.6), road.width) / 2 : 0;
          const sx = clamp(p.x + out, small ? 152 : 190, map.width - 82);
          stop.style.transform = `translate(${sx.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
          events.push({ at: total + length * fork, on: (lit) => stop.toggleAttribute("data-lit", lit) });
        }
      }
      legs.push({ ...leg, path: bed, bed, start: total, length, table });
      total += length;
    });
    if (end) events.push({ at: total - 6, on: (lit) => end.toggleAttribute("data-lit", lit) });
    events.sort((a, b) => a.at - b.at);
    litDots = litEvents = 0;
    events.forEach((e) => e.on(false));
    root.setAttribute("data-journey-ready", "");
    pos = reduced.matches ? total : target();
    place(true);
  };

  /* ---------- scroll to path ---------- */
  const target = () => {
    const box = root.getBoundingClientRect();
    const vh = innerHeight;
    // The leaf keeps a little below the middle of the window, and flies on
    // ahead, up over the horizon, while the camera follows the walkers.
    const base = root.clientWidth < 720 ? 0.68 : 0.6;
    const lead = clamp(-box.top / (vh * 1.1), 0, 1) - clamp((-box.top - heroRun) / (vh * 0.7), 0, 1);
    const y = -box.top + vh * (reduced.matches ? base : base + (0.4 - base) * lead);
    for (const leg of legs) {
      if (y >= leg.to) continue;
      const u = clamp((y - leg.from) / Math.max(1, leg.to - leg.from), 0, 1);
      let lo = 0, hi = leg.table.length - 1;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (leg.table[m] <= u) lo = m;
        else hi = m;
      }
      const f = (u - leg.table[lo]) / Math.max(1e-6, leg.table[hi] - leg.table[lo]);
      return leg.start + (leg.length * (lo + clamp(f, 0, 1))) / (leg.table.length - 1);
    }
    return total;
  };

  const legAt = (l: number) => legs.find((g) => l <= g.start + g.length) ?? legs[legs.length - 1];
  let activeLeg = -1;

  const place = (snap = false) => {
    if (!legs.length) return;
    const leg = legAt(pos);
    const l = clamp(pos - leg.start, 0, leg.length);
    const p = leg.path.getPointAtLength(l);
    const q = leg.path.getPointAtLength(Math.min(leg.length, l + 3)), o = leg.path.getPointAtLength(Math.max(0, l - 3));
    const want = (Math.atan2(q.y - o.y, q.x - o.x) * 180) / Math.PI + 50; // the drawn leaf points up and to the right
    let turn = ((want - angle + 540) % 360) - 180;
    if (turn < -180) turn += 360;
    angle += snap ? turn : turn * 0.16;
    leaf.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) rotate(${angle.toFixed(1)}deg)`;

    leaf.toggleAttribute("data-night", nights.some(([a, b]) => p.y > a && p.y < b));
    leaf.toggleAttribute("data-verge", leg.kind === "walk");

    // Draw the ground of the path up to the leaf. Only legs that changed.
    const idx = legs.indexOf(leg);
    for (let i = Math.max(0, Math.min(idx, activeLeg)); i <= (activeLeg < 0 ? legs.length - 1 : Math.max(idx, activeLeg)); i++) {
      const g = legs[i];
      g.bed.style.strokeDashoffset = String(i < idx ? 0 : i > idx ? g.length : g.length - l);
    }
    activeLeg = idx;

    while (litDots < dots.length && dots[litDots].at <= pos) dots[litDots++].el.classList.add(styles.lit);
    while (litDots > 0 && dots[litDots - 1].at > pos) dots[--litDots].el.classList.remove(styles.lit);
    while (litEvents < events.length && events[litEvents].at <= pos) events[litEvents++].on(true);
    while (litEvents > 0 && events[litEvents - 1].at > pos) events[--litEvents].on(false);
  };

  let gone = false;
  const redraw = () => {
    if (gone) return;
    activeLeg = -1;
    draw();
  };

  /* ---------- the descent ---------- */
  const mm = gsap.matchMedia();
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    const hero = root.querySelector<HTMLElement>("[data-hero]");
    const stage = root.querySelector<HTMLElement>("[data-journey-stage]");
    const land = root.querySelector<HTMLElement>("[data-journey-land]");
    const parts = Array.from(root.querySelectorAll<HTMLElement>("[data-part]"));
    const skies = Array.from(root.querySelectorAll<HTMLElement>("[data-journey-stage] [data-depth]")).filter((el) => el instanceof HTMLElement);
    const deck = root.querySelector<HTMLElement>("[data-part]")?.parentElement;
    const walk = hero && stage ? walkScene(hero, stage) : null;
    let size = "";
    const RISE = { far: 0.16, mid: 0.34, near: 0.55 } as const;
    let fall = -1;
    let on = true, seen = true, before = performance.now();
    const drawnAgain = () => {
      valley?.stop();
      valley = null;
      size = "";
      redraw();
    };
    if (hero && stage)
      stageValley(hero, stage, () => on, drawnAgain).then((v) => {
        if (!v) return;
        if (!on) return v.stop();
        valley = v;
        size = "";
        redraw();
      });
    const watch = new IntersectionObserver(([e]) => (seen = e.isIntersecting));
    if (stage) watch.observe(stage);

    const tick = () => {
      const now = performance.now(), dt = (now - before) / 1000;
      before = now;
      const goal = target();
      const gapTo = goal - pos;
      if (Math.abs(gapTo) > 0.3) {
        // Ease after the scroll, a touch slower over long hops.
        pos += gapTo * 0.13;
        place();
      }
      if (!hero || !stage || !land) return;
      const run = hero.offsetHeight - stage.offsetHeight;
      const s = clamp(stage.getBoundingClientRect().top - hero.getBoundingClientRect().top, 0, run);
      // First the fall through the clouds, then the walk to the signpost.
      const drop = Math.min(run, deck?.offsetHeight || run);
      const p = drop > 0 ? clamp(s / drop, 0, 1) : 1;
      const w = run > drop ? clamp((s - drop) / (run - drop), 0, 1) : 1;
      const H = stage.offsetHeight;
      const shape = `${stage.offsetWidth}x${H}x${root.hasAttribute("data-journey-ready")}`;
      if (shape !== size) {
        size = shape;
        fall = -1;
        if (valley) valley.measure();
        else walk?.measure();
      }
      valley?.frame(p, w, seen && !document.hidden, dt);
      if (Math.abs(p + w - fall) < 0.0002) return;
      fall = p + w;
      // The valley comes up out of the mist, far hills first.
      const q = clamp((p - 0.16) / 0.84, 0, 1);
      const up = (1 - q) ** 1.6;
      land.style.transform = `translate3d(0, ${(up * 104).toFixed(2)}%, 0)`;
      if (!valley) walk?.update(w, up);
      skies.forEach((el) => {
        el.style.translate = `0 ${(-p * H * (RISE[el.dataset.depth as keyof typeof RISE] ?? 0.3)).toFixed(1)}px`;
      });
      // The cloud deck parts as you fall through it.
      parts.forEach((el) => {
        const k = Number(el.dataset.part);
        el.style.transform = `translate3d(${(k * p * 1.5).toFixed(2)}%, 0, 0) scale(${(1 + p * 0.22).toFixed(3)})`;
      });
      stage.style.setProperty("--fall", p.toFixed(3));
    };
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      on = false;
      watch.disconnect();
      valley?.stop();
      valley = null;
      walk?.stop();
    };
  });

  /* ---------- keep up with the page ---------- */
  let timer = 0;
  let size = "";
  const ro = new ResizeObserver(() => {
    // Content opening (an answer, a new activity) moves everything below it.
    const now = `${root.clientWidth}x${root.offsetHeight}`;
    if (now === size) return;
    size = now;
    clearTimeout(timer);
    timer = window.setTimeout(redraw, legs.length ? 160 : 0);
  });
  ro.observe(root);
  document.fonts?.ready.then(redraw);

  return () => {
    gone = true;
    clearTimeout(timer);
    ro.disconnect();
    mm.revert();
    drawn.forEach((el) => el.remove());
  };
}
