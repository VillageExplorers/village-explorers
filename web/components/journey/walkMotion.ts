import { gsap } from "gsap";
import { CAMERA, DRAWN, HILL_DISTANCE, HILL_TRAVEL, ROADSIDE, ROAD_WIDTH, roadX } from "./walkMap";
import { VALLEY } from "./valleyMap";

/*
  The camera behind the two explorers (components/journey/Walk.tsx). Given how
  far the walk has come (0 to 1) it draws the road ahead in perspective, lets
  the roadside pass by, brings the valley closer, and at the top of the rise
  sends the walkers on down to the signpost. The numbers are in walkMap.ts.
*/
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const f1 = (v: number) => v.toFixed(1);

export type WalkScene = { measure: () => void; update: (walk: number, up: number) => void; stop: () => void };

export function walkScene(hero: HTMLElement, stage: HTMLElement): WalkScene | null {
  const scene = hero.querySelector<HTMLElement>("[data-walk]");
  const camp = hero.querySelector<HTMLElement>("[data-camp]");
  const sign = hero.querySelector<HTMLElement>("[data-signpost]");
  const note = hero.querySelector<HTMLElement>("[data-hero-card]");
  if (!scene || !camp || !sign) return null;
  const one = <T extends Element>(sel: string) => scene.querySelector<T>(sel)!;
  const ground = one<SVGPathElement>("[data-walk-ground]"), clip = one<SVGPathElement>("[data-walk-clip]"), rim = one<SVGPathElement>("[data-walk-rim]");
  const verge = one<SVGPathElement>("[data-walk-verge]"), road = one<SVGPathElement>("[data-walk-road]");
  const walkers = one<SVGGElement>("[data-walkers]");
  const legs = Array.from(scene.querySelectorAll<SVGGElement>("[data-leg]"));
  const bodies = Array.from(scene.querySelectorAll<SVGGElement>("[data-body]"));
  const beside = Array.from(scene.querySelectorAll<SVGGElement>("[data-roadside]"));
  const hills = Array.from(hero.querySelectorAll<SVGGElement>("[data-hill]"));
  // The point everything grows away from: where the valley's road meets the sky.
  const VANISH = [760, 262];

  let W = 0, H = 0, land = 0, small = false;
  let campAt = [0, 0], dest = [0, 0];
  let last = "";

  const measure = () => {
    last = "";
    W = stage.offsetWidth;
    H = stage.offsetHeight;
    small = W < 720;
    land = hero.querySelector<HTMLElement>("[data-journey-land]")!.offsetHeight;
    // Where the signpost and the note rest at the bottom of the scene, before any camera.
    const inner = camp.offsetParent as HTMLElement | null;
    if (!inner) {
      H = 0; // Not laid out yet: the page is measured first.
      return;
    }
    const pad = parseFloat(getComputedStyle(camp).bottom) || 0;
    campAt = [inner.offsetLeft + camp.offsetLeft, H - pad - camp.offsetHeight];
    const s = sign.getBoundingClientRect(), c = camp.getBoundingClientRect(), k = c.width / camp.offsetWidth || 1;
    const x = campAt[0] + (s.left - c.left) / k, y = campAt[1] + (s.top - c.top) / k;
    dest = small ? [x - 28, y + (s.height / k) * 0.99] : [x - 100, y + (s.height / k) * 0.95];
  };

  const update = (walk: number, up: number) => {
    const key = `${walk.toFixed(4)} ${up.toFixed(4)}`;
    if (key === last || !H) return;
    last = key;
    const cam = CAMERA.travel * walk;
    const F = CAMERA.lens * H, horizon = CAMERA.horizon * H;
    const lookX = roadX(cam + CAMERA.lead);
    const px = (x: number, z: number) => W / 2 + ((x - lookX) * F) / (z - cam);
    const py = (z: number) => horizon + F / (z - cam);

    /* ---------- the valley comes closer ---------- */
    const zoom = HILL_DISTANCE.map((d) => d / (d + HILL_TRAVEL * (1 - walk)));
    hills.forEach((g, i) => {
      const k = zoom[i] ?? 1;
      gsap.set(g, { x: VANISH[0] * (1 - k), y: VANISH[1] * (1 - k) + up * i * 34, scale: k, svgOrigin: "0 0", smoothOrigin: false });
    });

    // The signpost is staked into the front hill, so it moves as that hill does.
    const z = zoom[zoom.length - 1];
    const fit = Math.max(W / VALLEY.w, land / VALLEY.h);
    const vx = W / 2 + (VANISH[0] - VALLEY.w / 2) * fit, vy = H - (VALLEY.h - VANISH[1]) * fit;
    camp.style.transform = walk >= 1 ? "" : `translate(${f1((vx - campAt[0]) * (1 - z))}px, ${f1((vy - campAt[1]) * (1 - z) + up * H)}px) scale(${z.toFixed(4)})`;
    const seen = up < 0.02 && walk > 0.45;
    camp.toggleAttribute("data-away", !seen);
    // The note is pinned up once the walkers are past it.
    note?.toggleAttribute("data-away", walk < 0.94);

    /* ---------- the rise, and the road over it ---------- */
    scene.style.transform = `translate3d(0, ${f1(up * H * 0.62)}px, 0)`;
    scene.style.visibility = up > 0.99 ? "hidden" : "visible";
    const near = cam + 0.7, far = CAMERA.rise;
    const top = far - cam > 0.72 ? py(far) : H * 2;
    const over = top > H + 60;
    [ground, rim, verge, road].forEach((el) => (el.style.display = over ? "none" : ""));
    if (!over) {
      const bow = H * 0.05, mid = px(roadX(far), far);
      const crest = `M-20 ${f1(top + bow * 1.6)}C${f1(W * 0.22)} ${f1(top + bow * 0.5)} ${f1(mid - W * 0.2)} ${f1(top)} ${f1(mid)} ${f1(top)}S${f1(W * 0.84)} ${f1(top + bow * 0.4)} ${f1(W + 20)} ${f1(top + bow * 1.3)}`;
      [ground, clip].forEach((el) => el.setAttribute("d", `${crest}V${f1(H + 40)}H-20Z`));
      rim.setAttribute("d", crest);
      const side = (half: number) => {
        const l: string[] = [], r: string[] = [];
        for (let i = 0; i <= 26; i++) {
          // Closer steps near the camera, where the road is widest.
          const at = near + (far - near) * (i / 26) ** 2;
          const y = f1(py(at) - (i === 26 ? 1 : 0));
          l.push(`${f1(px(roadX(at) - half, at))} ${y}`);
          r.unshift(`${f1(px(roadX(at) + half, at))} ${y}`);
        }
        return `M${l.join("L")}L${r.join("L")}Z`;
      };
      road.setAttribute("d", side(ROAD_WIDTH / 2));
      verge.setAttribute("d", side(ROAD_WIDTH / 2 + 0.055));
    }

    /* ---------- what you pass ---------- */
    beside.forEach((el, i) => {
      const it = ROADSIDE[i], away = it.z - cam;
      const x = px(roadX(it.z) + it.x, it.z), size = (it.h * F) / away;
      const show = away > 0.5 && x > -size && x < W + size;
      el.style.display = show ? "" : "none";
      // Fades as it reaches the edge of the frame, before it is only a blur of colour.
      if (show) el.style.opacity = clamp((away - 0.75) / 0.75).toFixed(2);
      if (show) el.setAttribute("transform", `translate(${f1(x)} ${f1(py(it.z))}) scale(${(size / DRAWN[it.kind]).toFixed(3)})`);
    });

    /* ---------- the walkers ---------- */
    const on = smooth(clamp((walk - CAMERA.ahead) / (1 - CAMERA.ahead)));
    const from = [W / 2, py(cam + CAMERA.lead)];
    const tall = H * (small ? 0.27 : 0.34) * (1 - on) + (small ? 112 : 138) * on;
    // Each step is a stretch of road, so they stand still when you do.
    const step = walk * CAMERA.travel * 2.3 * Math.PI, pace = 1 - on ** 6;
    walkers.setAttribute("transform", `translate(${f1(from[0] + (dest[0] - from[0]) * on)} ${f1(from[1] + (dest[1] - from[1]) * on)}) scale(${(tall / 204).toFixed(4)})`);
    legs.forEach((g, i) => {
      // From behind, a step is a foot lifting and folding away.
      const lift = Math.max(0, Math.sin(step * (i > 1 ? 1.5 : 1) + (i % 2) * Math.PI)) * pace;
      g.setAttribute("transform", `translate(0 ${f1(-lift * (i > 1 ? 4 : 6))}) scale(1 ${(1 - lift * 0.13).toFixed(3)})`);
    });
    bodies.forEach((g, i) => {
      const beat = step * (i ? 1.5 : 1);
      g.setAttribute("transform", `translate(0 ${f1(-Math.abs(Math.sin(beat)) * 3 * pace)}) rotate(${(Math.sin(beat) * 1.3 * pace).toFixed(2)} ${i ? 51 : -26} 0)`);
    });
  };

  // Reached by keyboard before you have walked there: go there.
  const focus = () => {
    if (camp.hasAttribute("data-away")) window.scrollTo({ top: hero.getBoundingClientRect().top + scrollY + hero.offsetHeight - innerHeight, behavior: "instant" });
  };
  camp.addEventListener("focusin", focus);

  return {
    measure,
    update,
    stop: () => {
      camp.removeEventListener("focusin", focus);
      camp.removeAttribute("data-away");
      note?.removeAttribute("data-away");
      camp.style.transform = "";
      scene.style.visibility = "";
    },
  };
}
