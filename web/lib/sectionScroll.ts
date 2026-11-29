/*
  Homepage section scrolling (browser only).

  The sticky header covers the top of the window, so a section is scrolled
  to just below the header's real, measured height: its beginning is never
  hidden. Smooth unless the person prefers reduced motion.
*/

export function headerHeight(): number {
  const header = document.querySelector<HTMLElement>("[data-site-header]");
  return header ? header.getBoundingClientRect().height : 72;
}

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where the window must scroll to so the section starts right under the header. */
export function sectionTop(el: HTMLElement): number {
  return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - headerHeight()));
}

export function scrollToSection(id: string, opts: { smooth?: boolean } = {}): boolean {
  const el = document.getElementById(id);
  if (!el) return false;
  const smooth = (opts.smooth ?? true) && !prefersReducedMotion();
  window.scrollTo({ top: sectionTop(el), behavior: smooth ? "smooth" : "instant" }); // "auto" would follow the CSS smooth setting
  return true;
}

/**
 * Calls onDone once a programmatic scroll towards `target` has settled.
 * Uses scrollend where the browser has it; otherwise waits for scroll
 * events to stop. A safety timeout covers interrupted scrolls.
 */
export function whenScrollSettles(target: number, onDone: () => void): () => void {
  let quiet = 0;
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    cleanup();
    onDone();
  };
  const hasScrollEnd = "onscrollend" in window;
  const onScroll = () => {
    window.clearTimeout(quiet);
    quiet = window.setTimeout(done, 250);
  };
  const safety = window.setTimeout(done, 2500);
  const cleanup = () => {
    window.clearTimeout(quiet);
    window.clearTimeout(safety);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("scrollend", done);
  };
  if (hasScrollEnd) window.addEventListener("scrollend", done);
  else window.addEventListener("scroll", onScroll, { passive: true });
  // Already there (or the page can't scroll further): nothing will move.
  const maxY = document.documentElement.scrollHeight - window.innerHeight;
  if (Math.abs(window.scrollY - Math.min(target, maxY)) < 2) window.setTimeout(done, 0);
  else if (!hasScrollEnd) onScroll();
  return cleanup;
}
