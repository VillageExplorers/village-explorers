/*
  Homepage section scrolling (browser only).

  The sticky header covers the top of the window, so a section is scrolled
  to just below the header's real, measured height: its beginning is never
  hidden. The scroll is animated here rather than by the browser so that
  every jump, short or long, takes 350 to 700 ms. People who prefer reduced
  motion get an instant jump.
*/

export function headerHeight(): number {
  const header = document.querySelector<HTMLElement>("[data-site-header]");
  return header ? header.getBoundingClientRect().height : 72;
}

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where the window must scroll to so the section starts right under the header. */
export function sectionTop(el: HTMLElement): number {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  // A section can ask to be entered further in (a negative scroll margin: the homepage's 3D walk).
  const into = Math.min(0, parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
  return Math.min(max, Math.max(0, Math.round(el.getBoundingClientRect().top - into + window.scrollY - headerHeight())));
}

export const MIN_MS = 350;
export const MAX_MS = 700;

/** Longer jumps take a little longer, always within 350–700 ms. */
export function scrollDuration(distance: number): number {
  return Math.round(Math.min(MAX_MS, Math.max(MIN_MS, 280 + Math.sqrt(Math.abs(distance)) * 6)));
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
// "instant", not "auto": auto would follow the stylesheet's smooth setting and fight the animation.
const jump = (y: number) => window.scrollTo({ top: y, behavior: "instant" });

/**
 * Scrolls so the section starts under the header, then calls onDone once it
 * is exactly there. Returns a cancel function (onDone is then not called),
 * or null when there is no such section. A wheel, touch or key press by the
 * person stops the animation where it is.
 */
export function scrollToSection(id: string, opts: { smooth?: boolean; onDone?: () => void } = {}): (() => void) | null {
  const el = document.getElementById(id);
  if (!el) return null;
  const finish = () => {
    jump(sectionTop(el)); // re-measured: images or fonts may have moved it
    opts.onDone?.();
  };
  const from = window.scrollY;
  const distance = sectionTop(el) - from;
  if (!(opts.smooth ?? true) || prefersReducedMotion() || Math.abs(distance) < 2) {
    finish();
    return () => {};
  }

  const duration = scrollDuration(distance);
  let start = 0;
  let frame = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    window.clearTimeout(safety);
    for (const ev of ["wheel", "touchstart", "keydown"] as const) window.removeEventListener(ev, interrupt);
  };
  const interrupt = () => {
    stop();
    opts.onDone?.(); // the person took over: hand the underline back to the scroll position
  };
  const step = (now: number) => {
    if (stopped) return;
    if (!start) start = now;
    const t = Math.min(1, (now - start) / duration);
    // Aim at the live position each frame so a late layout shift doesn't throw it off.
    jump(from + (sectionTop(el) - from) * ease(t));
    if (t < 1) frame = requestAnimationFrame(step);
    else {
      stop();
      finish();
    }
  };
  // If frames are held back (a background tab), land on time anyway.
  const safety = window.setTimeout(() => {
    if (stopped) return;
    stop();
    finish();
  }, duration + 80);
  for (const ev of ["wheel", "touchstart", "keydown"] as const) window.addEventListener(ev, interrupt, { passive: true });
  frame = requestAnimationFrame(step);
  return stop;
}
