"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { heroSkyMotion } from "./heroSkyMotion";

gsap.registerPlugin(ScrollTrigger);

/*
  Playful motion for the public website (GSAP, https://gsap.com).

  - Every page arrives with a gentle rise.
  - The homepage hero's sky comes alive (heroSkyMotion.ts): the cloud
    lettering billows into place, the sun rises from behind its clouds and
    the atmosphere drifts. Below it the woodland builds: hills rise,
    trees pop up, leaves drift down, and "Today's Discovery" is pinned on.
    Scrolling past it, the hills move at different depths.
  - Section headings, cards and list stops float in as they scroll into view.
  - The "how it works" step numbers bounce in one after the other.
  - Cards lean a little towards the mouse.
  - A dotted honey trail at the top of the window fills as you read.

  Content is never hidden without script: the only thing hidden before this
  runs is the hero, and only when the html element carries .ve-motion (set by
  an inline script in the root layout), with a CSS failsafe that shows it
  after 2 s regardless. People who prefer reduced motion get none of this.
*/

const REVEAL = [
  ".ve-section .ve-card",
  ".ve-section ol > li",
  ".ve-section details",
  ".ve-section article",
  ".ve-section figure",
].join(",");

export function PageMotion() {
  const pathname = usePathname();
  const trailRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.getElementById("main");
    if (!root) return;
    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      /* ---------- page arrival ---------- */
      const hero = root.querySelector<HTMLElement>("[data-hero]");
      if (!hero) {
        const first = root.firstElementChild;
        if (first) gsap.from(first, { y: 28, opacity: 0, duration: 0.7, ease: "power3.out", clearProps: "transform,opacity" });
      }

      /* ---------- homepage hero ---------- */
      let heroCleanup = () => {};
      if (hero) {
        const q = gsap.utils.selector(hero);
        const copy = q("[data-hero-copy] > *:not([data-cloud-headline])");
        const card = q("[data-hero-card]");
        gsap.set(hero, { visibility: "visible" });
        const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
        tl.from(copy, { y: 34, opacity: 0, duration: 0.8, stagger: 0.12, clearProps: "transform,opacity" }, 0.9)
          .from(q('[data-scene="far"]'), { y: 70, duration: 0.9 }, 0.15)
          .from(q('[data-scene="mid"]'), { y: 80, duration: 0.9 }, 0.25)
          .from(q('[data-scene="near"]'), { y: 90, duration: 0.9 }, 0.35)
          .from(q('[data-scene="tree"]'), { scale: 0, transformOrigin: "50% 100%", duration: 0.7, stagger: { each: 0.07, from: "random" }, ease: "back.out(2.2)" }, 0.6)
          .from(q('[data-scene="trail"] path'), { opacity: 0, duration: 0.4, stagger: 0.18 }, 0.9)
          .from(q('[data-scene="leaf"]'), { y: -220, rotation: () => gsap.utils.random(-200, 200), opacity: 0, transformOrigin: "50% 50%", duration: 1.4, stagger: 0.18, ease: "bounce.out" }, 0.9)
          .from(card, { y: -40, rotation: -9, opacity: 0, transformOrigin: "50% 0%", duration: 0.9, ease: "back.out(2)", clearProps: "transform,opacity" }, 0.7)
          .from(q('[data-hero-card] [aria-hidden="true"]'), { scaleX: 0, duration: 0.35, ease: "power2.out" }, 1.25);

        heroCleanup = heroSkyMotion(hero, tl);

        // Idle life: the leaves sway.
        tl.add(() => {
          q('[data-scene="leaf"]').forEach((leaf, i) =>
            gsap.to(leaf, { rotation: i % 2 ? 9 : -9, transformOrigin: "50% 100%", duration: 1.8 + i * 0.4, repeat: -1, yoyo: true, ease: "sine.inOut" }),
          );
        });

        // Depth on scroll: near layers move further than far ones.
        const depth: [string, number][] = [
          ["[data-sun]", -14],
          ['[data-depth="far"]', -40],
          ['[data-depth="mid"]', -80],
          ['[data-depth="near"]', -120],
          ['[data-scene="far"]', 8],
          ['[data-scene="mid"]', 18],
          ['[data-scene="near"]', 30],
        ];
        for (const [sel, y] of depth) {
          const els = q(sel);
          if (!els.length) continue;
          // yPercent is a separate channel from the intro's y, so the two add up.
          gsap.to(els, { yPercent: y, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: 0.6 } });
        }
      }

      /* ---------- section headings ---------- */
      gsap.utils.toArray<HTMLElement>(".ve-section .ve-section-head", root).forEach((head) => {
        gsap.from(head.children, {
          y: 30,
          opacity: 0,
          duration: 0.7,
          stagger: 0.1,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: { trigger: head, start: "top 88%", once: true },
        });
      });

      /* ---------- cards, list stops, questions ---------- */
      const all = gsap.utils.toArray<HTMLElement>(REVEAL, root).filter((el) => !el.closest("[data-hero]"));
      // Only the outermost: a list inside a card moves with its card.
      const items = all.filter((el) => !all.some((other) => other !== el && other.contains(el)));
      gsap.set(items, { y: 40, opacity: 0, rotation: () => gsap.utils.random(-2.5, 2.5) });
      ScrollTrigger.batch(items, {
        start: "top 92%",
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, { y: 0, opacity: 1, rotation: 0, duration: 0.8, stagger: 0.09, ease: "back.out(1.5)", clearProps: "transform,opacity" }),
      });

      /* ---------- how it works: numbers bounce in ---------- */
      gsap.utils.toArray<HTMLElement>("#how-it-works li > span[aria-hidden]", root).forEach((num) => {
        gsap.from(num, {
          scale: 0,
          rotation: -40,
          duration: 0.8,
          ease: "elastic.out(1, 0.45)",
          clearProps: "transform",
          scrollTrigger: { trigger: num, start: "top 85%", once: true },
        });
      });

      /* ---------- philosophy vignettes wiggle in ---------- */
      gsap.utils.toArray<HTMLElement>("#philosophy li > div:first-child", root).forEach((v, i) => {
        gsap.from(v, {
          scale: 0.6,
          rotation: i % 2 ? 12 : -12,
          duration: 0.9,
          ease: "elastic.out(1, 0.5)",
          clearProps: "transform",
          scrollTrigger: { trigger: v, start: "top 90%", once: true },
        });
      });

      /* ---------- reading trail ---------- */
      const trail = trailRef.current;
      if (trail) {
        gsap.fromTo(
          trail,
          { scaleX: 0 },
          { scaleX: 1, ease: "none", scrollTrigger: { trigger: document.documentElement, start: "top top", end: "bottom bottom", scrub: 0.3 } },
        );
      }

      /* ---------- cards lean towards the mouse ---------- */
      const cleanups: (() => void)[] = [];
      if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
        gsap.utils.toArray<HTMLElement>(".ve-section .ve-card", root).forEach((card) => {
          // Forms are for filling in, not for wobbling.
          if (card.querySelector("input, textarea, select")) return;
          // Interactive previews (phone frame, explorer result) opt out too.
          if (card.closest("[data-no-tilt]")) return;
          const rx = gsap.quickTo(card, "rotationX", { duration: 0.5, ease: "power3.out" });
          const ry = gsap.quickTo(card, "rotationY", { duration: 0.5, ease: "power3.out" });
          gsap.set(card, { transformPerspective: 900 });
          const move = (e: PointerEvent) => {
            const r = card.getBoundingClientRect();
            ry(((e.clientX - r.left) / r.width - 0.5) * 6);
            rx(-((e.clientY - r.top) / r.height - 0.5) * 6);
          };
          const leave = () => {
            rx(0);
            ry(0);
          };
          card.addEventListener("pointermove", move);
          card.addEventListener("pointerleave", leave);
          cleanups.push(() => {
            card.removeEventListener("pointermove", move);
            card.removeEventListener("pointerleave", leave);
          });
        });
      }

      // Images and fonts can shift layout after the first paint.
      const refresh = () => ScrollTrigger.refresh();
      window.addEventListener("load", refresh);
      document.fonts?.ready.then(refresh);

      return () => {
        window.removeEventListener("load", refresh);
        cleanups.forEach((fn) => fn());
        heroCleanup();
      };
    });

    return () => mm.revert();
  }, [pathname]);

  return <div ref={trailRef} className="ve-reading-trail" aria-hidden="true" />;
}
