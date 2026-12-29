"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

/*
  Keeps the portal steady between pages:
  - a thin bar at the top as soon as a link is chosen, until the page arrives
  - a new page opens at its top; Back returns to where you were
  - saving something part-way down a page leaves you where you were
  - a problem is brought into view
  - a new page settles in with one short fade (none with reduced motion)
*/
/**
 * Puts the window at a position and keeps it there while the page settles: the
 * router may still scroll to the top, or to a #section, a moment later. Lets
 * go at once when the person scrolls, taps or types.
 */
function hold(top: number) {
  const put = () => { if (Math.abs(window.scrollY - top) > 1) window.scrollTo({ top, behavior: "instant" }); };
  const theirs = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  const stop = () => {
    clearTimeout(timer);
    window.removeEventListener("scroll", put);
    theirs.forEach((t) => window.removeEventListener(t, stop));
  };
  const timer = setTimeout(stop, 1000);
  put();
  window.addEventListener("scroll", put);
  theirs.forEach((t) => window.addEventListener(t, stop, { passive: true }));
  return stop;
}

export function Smooth() {
  const path = usePathname();
  const query = useSearchParams().toString();
  const [going, setGoing] = useState(false);
  const last = useRef(path);
  const saved = useRef<{ path: string; y: number } | null>(null);
  const back = useRef(false);
  const release = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const click = (e: MouseEvent) => {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
      if (!a || a.target || a.hasAttribute("download") || a.origin !== location.origin) return;
      if (!a.pathname.startsWith("/admin") || (a.pathname === location.pathname && a.search === location.search)) return;
      setGoing(true);
      clearTimeout(timer);
      timer = setTimeout(() => setGoing(false), 15000);
    };
    const submit = (e: SubmitEvent) => {
      if (!(e.target as Element).closest(".ve-admin-main")) return;
      saved.current = { path: location.pathname, y: window.scrollY };
      // Clear the last result from the address, so the same result twice still counts as news.
      const u = new URL(location.href);
      if (!u.searchParams.has("ok") && !u.searchParams.has("error")) return;
      u.searchParams.delete("ok");
      u.searchParams.delete("error");
      window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    };
    const pop = () => { back.current = true; };
    window.addEventListener("popstate", pop);
    document.addEventListener("click", click, true);
    document.addEventListener("submit", submit, true);
    return () => { window.removeEventListener("popstate", pop); document.removeEventListener("click", click, true); document.removeEventListener("submit", submit, true); clearTimeout(timer); };
  }, []);

  useLayoutEffect(() => {
    setGoing(false);
    if (last.current === path) back.current = false;
    const main = document.getElementById("main");
    const result = new URLSearchParams(query);
    if (last.current === path && !result.has("ok") && !result.has("error")) return;
    const was = saved.current;
    saved.current = null;
    release.current?.();
    if (last.current !== path) {
      last.current = path;
      // After a save the router can leave the next page part-way down.
      if (!back.current && !location.hash) release.current = hold(0);
      back.current = false;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        main?.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
      return;
    }
    if (result.has("error")) {
      const show = () => main?.querySelector(".ve-flash--error")?.scrollIntoView({ block: "center", behavior: "instant" });
      show();
      const frame = requestAnimationFrame(show);
      return () => cancelAnimationFrame(frame);
    }
    if (was?.path === path) release.current = hold(was.y);
  }, [path, query]);

  return <div className="ve-going" data-on={going ? "" : undefined} aria-hidden="true" />;
}
