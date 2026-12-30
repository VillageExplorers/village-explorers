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
export function Smooth() {
  const path = usePathname();
  const query = useSearchParams().toString();
  const [going, setGoing] = useState(false);
  const last = useRef(path);
  const saved = useRef<{ path: string; y: number } | null>(null);
  const back = useRef(false);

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
    if (last.current !== path) {
      last.current = path;
      // After a save the router can leave the next page part-way down.
      if (!back.current && !location.hash) window.scrollTo({ top: 0, behavior: "instant" });
      back.current = false;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        main?.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
      return;
    }
    const error = result.has("error");
    const settle = () => {
      if (error) main?.querySelector(".ve-flash--error")?.scrollIntoView({ block: "center", behavior: "instant" });
      else if (was?.path === path) window.scrollTo({ top: was.y, behavior: "instant" });
    };
    settle();
    // The router scrolls to the top (or to the #section) after this effect.
    const frame = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(frame);
  }, [path, query]);

  return <div className="ve-going" data-on={going ? "" : undefined} aria-hidden="true" />;
}
