import { clamp, glide, ramp } from "./ease";
import { FILM, HOLD, SECTIONS } from "./film";
import { modelBytes } from "./model";
import type { Valley3D } from "./scene";
import type { Words } from "./stops";

/*
  Plays the 3D walk (scene.ts) behind the whole homepage. The page's scroll is
  the film's clock: between sections you travel, at a section the camera has
  closed in on something and the section's own content is read there, on the
  page, as ordinary text and controls.

  Only for windows that can run it well. With no 3D hardware, data saver or
  reduced motion, and until it has loaded, the drawn page stays as it is.
*/
export type Film = {
  /** Draws the next frame; returns how far the fall through the clouds has got, 0 to 1. */
  frame: (dt: number) => number;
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
const picture = (src: string) =>
  new Promise<HTMLImageElement>((go) => {
    const img = new Image();
    img.onload = img.onerror = () => go(img);
    img.src = src;
  });

type Stop = { el: HTMLElement; body: HTMLElement; ground: string; top: number; height: number; length: number; shown: number };

export async function stageFilm(root: HTMLElement, live: () => boolean, lost: () => void): Promise<Film | null> {
  const get = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const layer = get("[data-film-layer]"), canvas = get<HTMLCanvasElement>("[data-valley3d]"), page = get("[data-film-page]"), veil = get("[data-film-veil]");
  const hero = get("[data-hero]"), stage = get("[data-journey-stage]"), deck = get("[data-journey-deck]");
  const camp = get("[data-camp]"), sign = get("[data-signpost]"), note = get("[data-hero-card]");
  if (!layer || !canvas || !page || !veil || !hero || !stage || !deck || !camp || !sign || !canRun()) return null;
  // Everything it needs starts on its way at once; the boards are lettered in the page's own type.
  const code = import("./scene"), model = modelBytes();
  code.catch(() => {});
  model.catch(() => {});
  await document.fonts?.ready;
  if (!live()) return null;

  const links = Array.from(sign.querySelectorAll<HTMLAnchorElement>("li a"));
  const small = innerWidth < 720;
  let valley: Valley3D;
  try {
    // What the journal, the billboard and the rest say is what their sections say.
    const words: Words = {};
    for (const { id, stop } of SECTIONS) words[stop] = document.getElementById(id)?.querySelector("h2")?.textContent?.trim();
    const h2 = root.querySelector("h2");
    const [{ createValley }, ...photos] = await Promise.all([code, ...Array.from(hero.querySelectorAll<HTMLImageElement>("[data-hero-card] img"), (i) => picture(i.src))]);
    valley = await createValley(canvas, {
      signs: links.map((a) => a.textContent!.trim()),
      words,
      fonts: { head: h2 ? getComputedStyle(h2).fontFamily : "serif", body: getComputedStyle(document.body).fontFamily },
      photos,
      small,
      model,
    });
  } catch (e) {
    console.warn("The 3D walk could not start; the drawn page stays.", e);
    return null;
  }
  // As sharp as the screen, unless that makes it stutter.
  const SHARPEST = Math.min(devicePixelRatio, small ? 2.5 : 1.75), SOFTEST = Math.min(devicePixelRatio, small ? 1.6 : 1);
  let density = SHARPEST;
  let shape = "";
  const fit = () => {
    const now = `${canvas.clientWidth}x${canvas.clientHeight}x${density}`;
    if (now === shape) return;
    shape = now;
    valley.resize(canvas.clientWidth, canvas.clientHeight, density);
  };
  fit();
  // At the top there is only sky to draw; the land follows while the headline is being read.
  await valley.ready(scrollY > innerHeight * 0.15);
  valley.draw(-2, 0);
  if (!live()) {
    valley.stop();
    return null;
  }

  /* ---------- the page makes room for the film, and you stay where you were ---------- */
  const head = () => document.querySelector<HTMLElement>("[data-site-header]")?.offsetHeight ?? 72;
  const jump = (top: number) => scrollTo({ top, behavior: "instant" });
  const staying = (change: () => void) => {
    const all = Array.from(root.querySelectorAll<HTMLElement>(":scope > section[id]"));
    const at = all.filter((s) => s.getBoundingClientRect().top <= head() + 2).pop();
    // Sections begin a little into their own box while the film plays (journey.module.css, --lead).
    const lead = (el: HTMLElement) => Math.max(0, -parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
    const into = at ? Math.max(0, head() - at.getBoundingClientRect().top - lead(at)) : 0;
    const past = root.getBoundingClientRect().bottom < head();
    const from = document.documentElement.scrollHeight - scrollY;
    change();
    if (past) jump(document.documentElement.scrollHeight - from);
    else if (at && at !== hero) jump(at.getBoundingClientRect().top + lead(at) + scrollY - head() + Math.min(into, at.offsetHeight * 0.6));
  };
  staying(() => root.setAttribute("data-film", ""));

  const html = document.documentElement;

  /* ---------- scroll to story time ---------- */
  let stops: Stop[] = [];
  let laid: ReturnType<Valley3D["signs"]> | null = null, at = 0;
  let words = 0, header = 72, view = 1, fall = 1, walk = 1, rest = 0;
  const measure = () => {
    fit();
    laid = null;
    header = head();
    view = stage.offsetHeight;
    fall = deck.offsetHeight;
    const copy = get("[data-hero-copy]");
    words = copy ? copy.getBoundingClientRect().bottom + scrollY : 0;
    // As in journey.module.css: --linger, and what follows each section's own height.
    const linger = (view + header) * 0.28;
    rest = linger;
    walk = Math.max(1, hero.offsetHeight - view - fall - linger);
    const origin = scrollY, stay = (view + header) * 0.3;
    stops = SECTIONS.slice(1).flatMap(({ id }) => {
      const el = document.getElementById(id), body = el?.querySelector<HTMLElement>(":scope > .ve-container");
      if (!el || !body) return [];
      const height = body.offsetHeight, style = getComputedStyle(el), spare = view - height;
      el.style.setProperty("--pin", `${Math.round(spare > 0 ? spare / 2 : spare)}px`);
      return [{ el, body, ground: style.backgroundColor, top: el.getBoundingClientRect().top - parseFloat(style.scrollMarginTop) + origin - header, height, length: Math.max(0, -spare) + stay, shown: -1 }];
    });
  };
  const story = (s: number) => {
    if (s < fall) return -2 + s / fall;
    if (s < fall + walk) return -1 + (s - fall) / walk;
    let from = fall + walk, length = rest;
    for (let i = 0; i <= stops.length; i++) {
      if (s < from + length) return i + (HOLD * (s - from)) / length;
      const next = stops[i];
      if (!next) return i + HOLD;
      const leave = from + length;
      if (s < next.top) return i + HOLD + ((1 - HOLD) * (s - leave)) / Math.max(1, next.top - leave);
      from = next.top;
      length = next.length;
    }
    return stops.length + HOLD;
  };

  /* ---------- the signpost's links over its boards, and the blocks ---------- */
  const overlay = () => {
    const s = canvas.getBoundingClientRect(), n = sign.getBoundingClientRect();
    const now = valley.signs();
    // The boards sway a little; what you press does not move for that.
    if (laid && now.every((b, i) => Math.abs(b.x - laid![i].x) + Math.abs(b.y - laid![i].y) < 3) && Math.abs(n.top - at) < 0.5) return;
    laid = now;
    at = n.top;
    now.forEach((b, i) => {
      const li = links[i].parentElement!, h = Math.max(44, b.h);
      Object.assign(li.style, { left: `${(s.left + b.x - n.left).toFixed(1)}px`, top: `${(s.top + b.y - (h - b.h) / 2 - n.top).toFixed(1)}px`, width: `${b.w.toFixed(1)}px`, height: `${h.toFixed(1)}px` });
    });
  };
  const off = new AbortController(), { signal } = off;
  links.forEach((a, i) => {
    a.addEventListener("pointerenter", () => valley.rock(i), { signal });
    a.addEventListener("focus", () => valley.rock(i), { signal });
  });
  const blockAt = (e: MouseEvent) => ((e.target as Element).closest("a, button, [data-hero-card]") ? -1 : valley.blockAt(e.clientX, e.clientY - canvas.getBoundingClientRect().top));
  hero.addEventListener("click", (e) => {
    const i = blockAt(e);
    if (i >= 0) valley.hop(i);
  }, { signal });
  hero.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") hero.style.cursor = blockAt(e) >= 0 ? "pointer" : "";
  }, { signal });
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost();
  }, { signal });
  // Tabbing into a section that has not been reached yet goes there.
  root.addEventListener("focusin", (e) => {
    const to = e.target as HTMLElement;
    const stop = stops.find((s) => s.body.contains(to));
    if (!stop || (stop.shown > 0.9 && !to.matches(":focus-visible"))) return;
    const y = to.getBoundingClientRect().top - stop.body.getBoundingClientRect().top;
    const now = scrollY - stop.top, room = Math.max(0, stop.height - view);
    const inView = now >= 0 && now <= stop.length && y - Math.min(now, room) > 0 && y - Math.min(now, room) < view - 90;
    if (!inView) jump(stop.top + Math.min(room, Math.max(0, y - view * 0.4)));
  }, { signal });

  const skies = Array.from(layer.querySelectorAll<HTMLElement>("[data-hour]"), (el) => ({ el, hour: el.dataset.hour!, was: -1 }));
  const marks = new Map(Array.from(root.querySelectorAll<HTMLElement>("[data-journey-stop]"), (el) => [el.dataset.journeyStop!, el]));
  const see = (el: HTMLElement, v: number) => {
    el.style.opacity = v.toFixed(3);
    el.style.visibility = v < 0.004 ? "hidden" : "visible";
  };

  let t = NaN, speed = 0, jumping = false, cover = 0, last = 0, turn = 0, slow = 0, frames = 0, before = 0, tuned = false, near = -1, refit = false;
  measure();

  const frame = (dt: number) => {
    const s = scrollY, goal = story(s);
    if (Number.isNaN(t)) t = goal;
    // A long way to go (a link in the header): cut to it, behind a veil, instead of flying past everything.
    if (Math.abs(goal - t) > 1.3) jumping = true;
    if (jumping) {
      cover = Math.min(1, cover + dt / 0.16);
      if (cover === 1 && Math.abs(goal - last) < 0.004) {
        t = goal;
        speed = 0;
        jumping = false;
      }
    } else {
      cover = Math.max(0, cover - dt / 0.4);
      // The camera glides after the scroll and eases to rest, however the wheel steps.
      if (dt > 0) [t, speed] = glide(t, goal, speed, FILM.settle, dt);
      if (Math.abs(goal - t) < 0.0002 && Math.abs(speed) < 0.001) t = goal;
    }
    last = goal;
    see(veil, cover);
    veil.toggleAttribute("data-night", goal > 7.5);

    /* What is being read. */
    let ink = 0, paper = "";
    stops.forEach((stop, k) => {
      const i = k + 1;
      const v = jumping ? 0 : ramp(t, i - 0.11, i - 0.01) * (i === stops.length ? 1 : 1 - ramp(t, i + HOLD + 0.01, i + HOLD + 0.11));
      if (v !== stop.shown) {
        stop.shown = v;
        stop.body.style.opacity = v.toFixed(3);
        // It comes the last of the way with the camera, about the middle of the window.
        const before = t < i, scale = v === 1 ? "" : `scale(${(before ? 0.94 + 0.06 * v : 1.04 - 0.04 * v).toFixed(4)})`;
        stop.body.style.transformOrigin = `50% ${Math.round(before || stop.height < view ? Math.min(stop.height, view) / 2 : stop.height - view / 2)}px`;
        stop.body.style.transform = scale;
        stop.body.style.pointerEvents = v < 0.6 ? "none" : "";
      }
      if (v > ink) {
        ink = v;
        paper = stop.ground;
      }
    });
    see(page, ink * (t > 9.6 ? 0.76 : 1));
    if (paper) page.style.backgroundColor = paper;

    /* The hour of the day. */
    const hours: Record<string, number> = { day: ramp(t, -1.55, -1.08), golden: ramp(t, 3.3, 4.2), dusk: ramp(t, 5.6, 7), night: ramp(t, 8, 9.5) };
    skies.forEach((sky) => {
      const v = hours[sky.hour];
      if (v !== sky.was) see(sky.el, (sky.was = v));
    });
    root.toggleAttribute("data-down", t > -1.05);
    const here = Math.round(clamp(goal - HOLD / 2, 0, SECTIONS.length - 1));
    if (here !== near) {
      near = here;
      marks.forEach((el, id) => el.toggleAttribute("data-lit", SECTIONS[here].id === id));
    }

    // On a phone the header floats over the world, and is paper again while something is read (globals.css).
    const hud = ink > 0.35 ? "read" : s < words ? "sky" : "walk";
    if (hud !== page.dataset.hud) html.dataset.walk3d = page.dataset.hud = hud;
    if (hud === "read") html.style.setProperty("--hud", paper);

    camp.toggleAttribute("data-away", t < -0.12 || t > HOLD + 0.09);
    note?.toggleAttribute("data-away", t < -0.05 || t > HOLD + 0.06);

    const gone = root.getBoundingClientRect().bottom < 0 || document.hidden;
    // While something is being read, what moves behind it can move more slowly.
    turn = (turn + 1) % 3;
    // A new size empties the canvas, so it is drawn again at once.
    if (refit) fit();
    if (!gone && cover < 1 && (refit || ink < 1 || turn === 0)) valley.draw(t, Math.min(ink < 1 ? dt : dt * 3, 0.05));
    refit = false;
    if (t > -0.2 && t < HOLD + 0.12) overlay();

    if (!tuned && !gone && ink < 1 && dt < 0.25 && !valley.busy()) {
      slow += dt;
      if (++frames === 60) {
        const each = slow / frames;
        slow = frames = 0;
        if (before && each > before * 0.88) {
          // Fewer pixels did not help: something else sets the pace (a phone saving its battery draws 30 a second whatever it is given).
          density = SHARPEST;
          refit = tuned = true;
        } else if (each > 0.024 && density > SOFTEST) {
          before = each;
          density = Math.max(SOFTEST, density * 0.8);
          refit = true;
        } else before = 0;
      }
    }
    return clamp(t + 2);
  };

  return {
    frame,
    measure,
    stop: () => {
      off.abort();
      staying(() => root.removeAttribute("data-film"));
      root.removeAttribute("data-down");
      delete html.dataset.walk3d;
      delete page.dataset.hud;
      html.style.removeProperty("--hud");
      stops.forEach(({ el, body }) => {
        body.removeAttribute("style");
        el.style.removeProperty("--pin");
      });
      [page, veil, ...skies.map((x) => x.el)].forEach((el) => el.removeAttribute("style"));
      [camp, note].forEach((el) => el?.removeAttribute("data-away"));
      links.forEach((a) => a.parentElement!.removeAttribute("style"));
      hero.style.cursor = "";
      valley.stop();
    },
  };
}
