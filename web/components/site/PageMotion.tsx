"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { heroSkyMotion } from "./heroSkyMotion";
import { heroWind } from "./heroWind";
import { createWind } from "./wind";

gsap.registerPlugin(ScrollTrigger);

/*
  Playful motion for the public website (GSAP, https://gsap.com).

  - Every page arrives with a gentle rise.
  - The homepage hero comes alive: the sun rises from behind its cloud and
    warms the sky, the cloud lettering and the hills (heroSkyMotion.ts); one
    shared breeze moves trees, grasses, leaves and clouds (heroWind.ts,
    wind.ts). The landscape builds: hills rise,
    trees pop up and the founders' note is pinned on.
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
          .from(q("[data-hill]"), { y: (i) => 50 + i * 16, duration: 1.1, stagger: 0.08 }, 0.1)
          .from(q('[data-scene="tree"]'), { scale: 0, transformOrigin: "50% 100%", duration: 0.7, stagger: { each: 0.05, from: "random" }, ease: "back.out(2.2)" }, 0.6)
          .from(q('[data-scene="trail-dot"]'), { opacity: 0, duration: 0.5, stagger: 0.2 }, 1)
          .from(q("[data-signpost]"), { y: 30, opacity: 0, duration: 0.8, clearProps: "transform,opacity" }, 1)
          .from(card, { y: -40, rotation: -9, opacity: 0, transformOrigin: "50% 0%", duration: 0.9, ease: "back.out(2)", clearProps: "transform,opacity" }, 0.7)
          .from(q('[data-hero-card] [aria-hidden="true"]'), { scaleX: 0, duration: 0.35, ease: "power2.out" }, 1.25);

        // One breeze for the sky and the landscape.
        const wind = createWind();
        const skyCleanup = heroSkyMotion(hero, tl, wind);
        const windCleanup = heroWind(hero, wind);
        heroCleanup = () => {
          skyCleanup();
          windCleanup();
        };

        // On the homepage the descent (components/journey/journeyMotion.ts) owns depth.
        const scrollDepthOn = !hero.closest("[data-journey]");
        // Depth on scroll, kept very restrained. These move wrapper elements
        // that nothing else animates, so they never fight the intro (the old
        // sun jumped back behind its cloud because both used the same property).
        const scrollDepth = (sel: string, vars: gsap.TweenVars) => {
          const els = q(sel);
          if (els.length && scrollDepthOn) gsap.to(els, { ...vars, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: 0.6 } });
        };
        scrollDepth("[data-sun-stage]", { y: -30 });
        scrollDepth('[data-depth="far"]', { y: -16 });
        scrollDepth('[data-depth="mid"]', { y: -30 });
        scrollDepth('[data-depth="near"]', { y: -46 });
        // Landscape layers: a few drawing units apart, nearest moving most.
        [2, 3, 4, 5].forEach((n) => scrollDepth(`[data-hill="${n}"]`, { yPercent: (n - 1) * 0.9 }));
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

      // Looping storybook animations pause while their section is off screen.
      const sleepy = new IntersectionObserver(
        (entries) => entries.forEach((e) => e.target.toggleAttribute("data-sb-paused", !e.isIntersecting)),
        { rootMargin: "120px 0px" },
      );
      document.querySelectorAll("main section").forEach((s) => sleepy.observe(s));
      cleanups.push(() => {
        sleepy.disconnect();
        document.querySelectorAll("[data-sb-paused]").forEach((s) => s.removeAttribute("data-sb-paused"));
      });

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
