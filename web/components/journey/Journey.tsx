"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { trailStops } from "@/content/explore";
import { finds } from "@/components/explore/WoodlandTrail";
import { scrollToSection } from "@/lib/sectionScroll";
import { runJourney } from "./journeyMotion";
import { PLACES } from "./Scenery";
import { WalkPrompt } from "./WalkPrompt";
import styles from "./journey.module.css";

/**
 * One path, from the clouds to the lantern. Wraps the homepage and draws a
 * single trail behind its content: down through the sky, over the hero's
 * hills, and side to side through the clearings between sections. The leaf
 * from the logo travels it as you scroll and leaves the trail lit behind it.
 *
 * Where the road crosses between sections, a side road turns off to the next
 * one, with a wooden sign at the fork. The signs replace the small trail in the left margin: the same finds,
 * the same links, now standing on the path itself. With reduced motion the
 * whole path is simply there, already lit.
 *
 * On a computer or phone that can draw it, the page is one 3D walk instead:
 * the camera travels as you scroll, closes in on something at each section,
 * and that section is read there.
 */
export function Journey({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => (root.current ? runJourney(root.current, styles) : undefined), []);
  // The hero is where you start and the lantern is where you arrive: neither needs a marker.
  const stops = trailStops.filter((s) => s.id !== "welcome" && s.id !== "join");
  return (
    <div ref={root} className={styles.journey} data-journey>
      {children}
      {/* The same journey as one 3D walk, behind the page's content, once it has loaded (valley3d/stage.ts). */}
      <div className={styles.film} data-film-layer aria-hidden="true">
        <div className={styles.skyDay} data-hour="day" />
        <div className={styles.skyGolden} data-hour="golden" />
        <div className={styles.skyDusk} data-hour="dusk" />
        <div className={styles.skyNight} data-hour="night" />
        <canvas className={styles.valley3d} data-valley3d />
        <div className={styles.filmPage} data-film-page />
        <div className={styles.filmVeil} data-film-veil />
      </div>
      <div className={styles.path} data-journey-path aria-hidden="true">
        {stops.map((s) => (
          <svg key={s.id} className={styles.place} data-journey-place={s.id} viewBox="-60 -92 120 100" focusable="false">
            {PLACES[s.id]}
          </svg>
        ))}
        <div className={styles.leaf} data-journey-leaf>
          <svg viewBox="2 12 44 50" focusable="false">
            <path d="M10 54C8.6 56.6 7 58.6 4.6 60.6" fill="none" stroke="var(--ve-forest)" strokeWidth="2.6" strokeLinecap="round" />
            <path fill="var(--ve-forest)" stroke="#fff8e6" strokeWidth="1.6" paintOrder="stroke" d="M10 54C7.5 37 19 17.5 43 15C45 33 31 54.5 10 54Z" />
            {[[15.5, 48.5, 2.4], [19.16, 43.31, 2.2], [23.63, 37.75, 2], [28.91, 31.81, 1.8], [35, 25.5, 1.6]].map(([x, y, r]) => (
              <circle key={x} cx={x} cy={y} r={r} fill="var(--ve-honey)" />
            ))}
          </svg>
        </div>
      </div>
      <nav className={styles.stops} aria-label="Woodland trail: sections of this page">
        <ol>
          {stops.map((s) => (
            <li key={s.id} data-journey-stop={s.id}>
              <a
                href={`#${s.id}`}
                onClick={(e) => {
                  if (scrollToSection(s.id)) e.preventDefault();
                }}
              >
                <span className={styles.plank} aria-hidden="true" />
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  {finds[s.find]}
                </svg>
                <span className={styles.stopLabel}>{s.label}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <WalkPrompt />
    </div>
  );
}
