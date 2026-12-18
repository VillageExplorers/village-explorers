import { gsap } from "gsap";

/*
  Motion for the cloud-lettered hero sky (components/explore/CloudSky.tsx).
  Three layers move independently:

  - Cloud lettering: each letter billows into place, then bobs and breathes
    on its own rhythm. Hovering a word gives it a soft puff.
  - Atmospheric clouds drift slowly across the sky at different depths.
  - Sunlight: the sun rises out from behind its cloud bank, its glow
    breathes and its rays turn very slowly.

  Called inside PageMotion's reduced-motion check, so it never runs for
  people who prefer less motion. Returns a cleanup for its listeners.
*/
export function heroSkyMotion(hero: HTMLElement, tl: gsap.core.Timeline): () => void {
  const q = gsap.utils.selector(hero);
  const rand = gsap.utils.random;
  const letters = q("[data-cloud-letter]");
  const words = q<HTMLElement>("[data-cloud-word]");
  const clouds = q<HTMLElement>("[data-sky-cloud]");
  const cleanups: (() => void)[] = [];

  /* ---------- sunlight ---------- */
  tl.from(q("[data-sun]"), { yPercent: 58, scale: 0.8, duration: 2.6, ease: "power2.out" }, 0.2)
    .from(q("[data-sun-glow]"), { opacity: 0, scale: 0.4, svgOrigin: "0 0", duration: 2.4, ease: "sine.out" }, 0.5)
    .from(q("[data-sun-rays]"), { opacity: 0, scale: 0.55, svgOrigin: "0 0", duration: 1.8, ease: "power2.out" }, 1.2)
    .from(q("[data-sun-bank]"), { x: 50, opacity: 0, duration: 1.6, ease: "power2.out" }, 0);

  /* ---------- atmospheric clouds ---------- */
  tl.from(clouds, { opacity: 0, x: (i) => (i % 2 ? 70 : -70), duration: 1.8, stagger: 0.15, ease: "power2.out" }, 0.1);

  /* ---------- cloud lettering ---------- */
  tl.from(
    letters,
    {
      opacity: 0,
      scale: 0.3,
      y: 26,
      rotation: () => rand(-14, 14),
      transformOrigin: "50% 60%",
      duration: 1.1,
      ease: "back.out(1.7)",
      stagger: 0.035,
    },
    0.15,
  );

  /* ---------- idle life, once everything has arrived ---------- */
  tl.add(() => {
    // Every letter floats on its own breath.
    letters.forEach((el) => {
      gsap.to(el, {
        y: rand(-5, -2),
        rotation: rand(-2.2, 2.2),
        scale: rand(1.015, 1.04),
        transformOrigin: "50% 60%",
        duration: rand(2.6, 4.6),
        delay: rand(0, 1.2),
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    });
    // Whole words sway a touch, like a breeze moving them.
    words.forEach((el, i) => {
      gsap.to(el, { x: i % 2 ? 3 : -3, duration: rand(5, 7.5), repeat: -1, yoyo: true, ease: "sine.inOut" });
    });
    // The sky keeps drifting.
    clouds.forEach((el, i) => {
      const reach = el.dataset.depth === "near" ? 90 : el.dataset.depth === "mid" ? 60 : 36;
      gsap.to(el, { x: `+=${i % 2 ? -reach : reach}`, duration: rand(20, 32), repeat: -1, yoyo: true, ease: "sine.inOut" });
    });
    // Sunlight breathes and turns.
    gsap.to(q("[data-sun-rays]"), { rotation: 360, svgOrigin: "0 0", duration: 140, repeat: -1, ease: "none" });
    gsap.to(q("[data-sun-glow]"), { scale: 1.12, svgOrigin: "0 0", duration: 3.4, repeat: -1, yoyo: true, ease: "sine.inOut" });
    gsap.to(q("[data-sun-disc]"), { scale: 1.035, svgOrigin: "0 0", duration: 2.7, repeat: -1, yoyo: true, ease: "sine.inOut" });
    gsap.to(q("[data-sun-bank]"), { x: 14, duration: 9, repeat: -1, yoyo: true, ease: "sine.inOut" });
  });

  /* ---------- a soft puff when a word is touched ---------- */
  words.forEach((word) => {
    const puff = () => {
      gsap.fromTo(word, { scale: 1 }, { scale: 1.05, duration: 0.28, yoyo: true, repeat: 1, ease: "sine.inOut", overwrite: "auto", transformOrigin: "50% 60%" });
    };
    word.addEventListener("pointerenter", puff);
    cleanups.push(() => word.removeEventListener("pointerenter", puff));
  });

  return () => cleanups.forEach((fn) => fn());
}
