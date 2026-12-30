"use client";

import { useEffect, useRef, useState } from "react";
import { trailStops } from "@/content/explore";
import { scrollToSection, sectionTop } from "@/lib/sectionScroll";
import styles from "./journey.module.css";

const SAYS = { on: "Keep scrolling", again: "Restart walk", end: "Start from beginning" } as const;
type Say = keyof typeof SAYS;
/** How long "Restart walk" stays after the scroll has stopped, so there is time to press it. */
const LINGER = 2600;

/**
 * The one sign at the foot of the window all along the walk. At rest it says
 * to keep scrolling, and pressing it goes on to the next stop; while you
 * scroll it offers to restart the walk; at the lantern, to start again.
 */
export function WalkPrompt() {
  const [say, setSay] = useState<Say>("on");
  const pressed = useRef<Say | null>(null);
  // What it said until just now: a finger already on its way means that one.
  const was = useRef<{ say: Say; until: number }>({ say: "on", until: 0 });
  const meant = () => (performance.now() < was.current.until ? was.current.say : say);

  useEffect(() => {
    const last = document.getElementById(trailStops[trailStops.length - 1].id);
    let rest = 0, from = scrollY;
    const ended = () => !!last && scrollY >= sectionTop(last) - 8;
    const settle = () => setSay(ended() ? "end" : "on");
    const onScroll = () => {
      // The page also moves by itself a little, when the 3D walk takes over or a phone's toolbar folds away.
      const moved = Math.abs(scrollY - from) > 24, top = scrollY < innerHeight * 0.4;
      window.clearTimeout(rest);
      rest = window.setTimeout(() => {
        from = scrollY;
        if (!ended() && scrollY >= innerHeight * 0.4) was.current = { say: "again", until: performance.now() + 500 };
        settle();
      }, LINGER);
      was.current.until = 0;
      if (ended()) setSay("end");
      else if (top) setSay("on");
      else if (moved) setSay("again");
    };
    settle();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(rest);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const go = () => {
    // What it said when it was pressed, even if it has changed since.
    const what = pressed.current ?? meant();
    pressed.current = null;
    if (what !== "on") return void scrollToSection("welcome");
    const next = trailStops.find((s) => {
      const el = document.getElementById(s.id);
      return el && s.id !== "welcome" && sectionTop(el) > scrollY + 8;
    });
    if (next) scrollToSection(next.id);
  };

  return (
    <div className={styles.prompt}>
      <button type="button" data-walk-prompt data-says={say} onPointerDown={() => (pressed.current = meant())} onPointerCancel={() => (pressed.current = null)} onClick={go}>
        <svg key={say} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          {say === "on" ? <path d="M12 4v15M6 13.5l6 6 6-6" /> : <path d="M5 5v5h5M5.6 10a7.5 7.5 0 1 1-1 5" />}
        </svg>
        {SAYS[say]}
      </button>
    </div>
  );
}
