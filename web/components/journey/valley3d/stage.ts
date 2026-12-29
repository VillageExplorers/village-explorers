import type { Box, Valley3D } from "./scene";

/*
  Puts the 3D valley (scene.ts) into the hero in place of the drawn one, and
  lays the signpost's real links over its boards. The drawn valley stays for
  anyone this cannot run for: no 3D hardware, data saver, reduced motion, or
  while it is still loading.
*/
export type ValleyStage = {
  /** The road in the last frame, for the page's own road to carry on from. */
  road: () => { line: [number, number][]; width: number };
  frame: (fall: number, walk: number, seen: boolean, dt: number) => void;
  measure: () => void;
  stop: () => void;
};

const canRun = () => {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (nav.connection?.saveData || (nav.deviceMemory ?? 8) <= 2) return false;
  // Slow, software-only 3D counts as none.
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return Boolean(gl);
};
const quiet = () =>
  new Promise<void>((go) => {
    const idle = () => ("requestIdleCallback" in window ? requestIdleCallback(() => go(), { timeout: 1500 }) : setTimeout(go, 300));
    if (document.readyState === "complete") idle();
    else addEventListener("load", idle, { once: true });
  });

export async function stageValley(hero: HTMLElement, stage: HTMLElement, live: () => boolean, lost: () => void): Promise<ValleyStage | null> {
  const canvas = stage.querySelector<HTMLCanvasElement>("[data-valley3d]");
  const camp = hero.querySelector<HTMLElement>("[data-camp]");
  const sign = hero.querySelector<HTMLElement>("[data-signpost]");
  const note = hero.querySelector<HTMLElement>("[data-hero-card]");
  if (!canvas || !camp || !sign || !canRun()) return null;
  // The words and pictures of the page come first.
  await Promise.all([quiet(), document.fonts?.ready]);
  if (!live()) return null;
  const links = Array.from(sign.querySelectorAll<HTMLAnchorElement>("li a"));
  let valley: Valley3D;
  try {
    const { createValley } = await import("./scene");
    valley = await createValley(canvas, links.map((a) => a.textContent!.trim()), getComputedStyle(document.body).fontFamily);
  } catch (e) {
    console.warn("The 3D valley could not start; the drawn one stays.", e);
    return null;
  }
  if (!live()) {
    valley.stop();
    return null;
  }

  // As sharp as the screen, unless that makes it stutter.
  let density = Math.min(devicePixelRatio, innerWidth < 720 ? 1.5 : 1.75);
  let slow = 0, frames = 0, size = "", at = -1;
  const measure = () => {
    const now = `${stage.clientWidth}x${stage.clientHeight}x${density}`;
    at = -1;
    if (now === size) return;
    size = now;
    valley.resize(stage.clientWidth, stage.clientHeight, density);
  };
  measure();

  const overlay = () => {
    const s = stage.getBoundingClientRect(), n = sign.getBoundingClientRect();
    valley.signs().forEach((b: Box, i) => {
      const li = links[i].parentElement!;
      const h = Math.max(44, b.h);
      Object.assign(li.style, { left: `${(s.left + b.x - n.left).toFixed(1)}px`, top: `${(s.top + b.y - (h - b.h) / 2 - n.top).toFixed(1)}px`, width: `${b.w.toFixed(1)}px`, height: `${h.toFixed(1)}px` });
    });
  };
  const rock = links.map((a, i) => {
    const go = () => valley.rock(i);
    a.addEventListener("pointerenter", go);
    a.addEventListener("focus", go);
    return () => {
      a.removeEventListener("pointerenter", go);
      a.removeEventListener("focus", go);
    };
  });
  // Tap a letter block and it hops.
  const blockAt = (e: MouseEvent) => {
    if ((e.target as Element).closest("a, button, [data-hero-card]")) return -1;
    const s = stage.getBoundingClientRect();
    return valley.blockAt(e.clientX - s.left, e.clientY - s.top);
  };
  const tap = (e: MouseEvent) => {
    const i = blockAt(e);
    if (i >= 0) valley.hop(i);
  };
  const hover = (e: PointerEvent) => {
    if (e.pointerType === "mouse") hero.style.cursor = at > 1.8 && blockAt(e) >= 0 ? "pointer" : "";
  };
  hero.addEventListener("click", tap);
  hero.addEventListener("pointermove", hover);
  const onLost = (e: Event) => {
    e.preventDefault();
    lost();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  camp.style.transform = "";
  valley.set(1, 0); // Everything is prepared here, before it is first seen.
  valley.draw(0);
  hero.setAttribute("data-valley", "3d");

  return {
    measure,
    road: valley.lastRoad,
    frame: (fall, walk, seen, dt) => {
      if (!seen) return;
      valley.set(fall, walk);
      valley.draw(Math.min(dt, 0.05));
      if (fall + walk !== at) {
        at = fall + walk;
        camp.toggleAttribute("data-away", walk < 0.86);
        note?.toggleAttribute("data-away", walk < 0.94);
        if (walk > 0.8) overlay();
      }
      if (fall > 0.05 && dt < 0.25) {
        slow += dt;
        if (++frames === 45) {
          if (slow / frames > 0.026 && density > 0.8) {
            density = Math.max(0.75, density * 0.78);
            measure();
          }
          slow = frames = 0;
        }
      }
    },
    stop: () => {
      hero.removeAttribute("data-valley");
      canvas.removeEventListener("webglcontextlost", onLost);
      hero.removeEventListener("click", tap);
      hero.removeEventListener("pointermove", hover);
      hero.style.cursor = "";
      rock.forEach((off) => off());
      links.forEach((a) => a.parentElement!.removeAttribute("style"));
      valley.stop();
    },
  };
}
