"use client";

import { useEffect, useRef, useState } from "react";
import { trailStops } from "@/content/explore";
import { scrollToSection } from "@/lib/sectionScroll";
import styles from "./explore.module.css";

export const finds: Record<string, React.ReactNode> = {
  leaf: <path d="M12 21C7 16 7 8 12 2c5 6 5 14 0 19zM12 20V6" />,
  footprints: <path d="M8 21c-2 0-3-2-3-4s1-5 3-5 3 3 3 5-1 4-3 4zM16 12c-2 0-3-2-3-4s1-5 3-5 3 3 3 5-1 4-3 4z" />,
  acorn: <path d="M6 10h12c0 7-3 11-6 12-3-1-6-5-6-12zM5 10c0-3 3-5 7-5s7 2 7 5M12 5V2" />,
  feather: <path d="M19 3C10 5 6 13 7 21c7-2 12-9 12-18zM5 22 16 7" />,
  cup: <path d="M4 9h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 11h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3" />,
  sprout: <path d="M12 21v-9M12 12c-5 0-7-3-7-7 4 0 7 3 7 7zm0 0c5 0 7-3 7-7-4 0-7 3-7 7" />,
  mushroom: <path d="M3 12C3 7 7 3 12 3s9 4 9 9zM9 12v7a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2v-7" />,
  heart: <path d="M12 20s-8-5-8-11a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z" />,
  map: <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15" />,
  lantern: <path d="M7 8h10v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2zM9 8V5h6v3M12 5V2M10 12h4v5h-4z" />,
};

/**
 * The Woodland Trail: a slim trail in the left margin on wide screens. It
 * fills as you read, and each stop you pass leaves a small discovery. Every
 * stop is also a link to its section. Nothing pins the page or scrolls it
 * for you. A small sun rides down it as you read, warming toward evening
 * and turning into the moon at the lantern (the page is one day, see
 * components/storybook/DaySky.tsx). Phones keep the dotted reading trail
 * at the top instead.
 */
export function WoodlandTrail() {
  const [seen, setSeen] = useState<Set<string>>(() => new Set(["welcome"]));
  const [current, setCurrent] = useState("welcome");
  const fill = useRef<HTMLSpanElement>(null);
  const sky = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const els = trailStops.map((s) => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const id = e.target.id;
          setCurrent(id);
          setSeen((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
        }
      },
      { rootMargin: "-40% 0px -55% 0px" },
    );
    els.forEach((el) => io.observe(el));
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - innerHeight;
        const p = max > 0 ? Math.min(1, scrollY / max) : 0;
        if (fill.current) fill.current.style.transform = `scaleY(${p})`;
        // The trail sun rides the tip of the fill and sets into the moon.
        sky.current?.style.setProperty("--day", p.toFixed(4));
      });
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <nav className={styles.trailRail} aria-label="Woodland trail: sections of this page">
      <span className={styles.trailLine} aria-hidden="true">
        <span ref={fill} className={styles.trailFill} />
      </span>
      <span ref={sky} className={styles.trailSky} aria-hidden="true">
        <span className={styles.trailSun}>
          <span className={styles.trailMoon} />
        </span>
      </span>
      <ol>
        {trailStops.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={current === s.id ? "location" : undefined}
              data-seen={seen.has(s.id)}
              onClick={(e) => {
                if (scrollToSection(s.id)) e.preventDefault();
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                {finds[s.find]}
              </svg>
              <span className={styles.trailLabel}>{s.label}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
