import { gsap } from "gsap";
import type { Wind } from "./wind";

/*
  Motion for the hero sky (components/explore/CloudSky.tsx).

  - Sunrise: the sun travels a curved path up and out from behind its large
    cloud, then settles. Its bloom and the soft shafts of light around it keep
    evolving slowly, never pulsing.
  - Light: one value, sunlight, follows how far the sun has emerged and how
    much of it a passing cloud covers. It warms the sky wash, the clouds and
    the cloud lettering together (via --sunlight) and dims the bloom.
  - Clouds drift with the shared wind; the wisp in front of the sun crosses
    it now and then, and the light dims while it does.
  - Cloud lettering forms softly, letter by letter, then floats; each
    letter's cloud swells and settles on its own clock.
  - Every cloud, letters included, is lit from the sun's current direction.

  Called inside PageMotion's reduced-motion check, so it never runs for people
  who prefer less motion. Returns a cleanup.
*/
export function heroSkyMotion(hero: HTMLElement, tl: gsap.core.Timeline, wind: Wind): () => void {
  const q = gsap.utils.selector(hero);
  const rand = gsap.utils.random;
  const sky = q<HTMLElement>("[data-sun-stage]")[0]?.parentElement;
  const sun = q<HTMLElement>("[data-sun]")[0];
  const core = q<HTMLElement>("[data-sun-core]")[0];
  const bloom = q<HTMLElement>("[data-sun-bloom]")[0];
  const haze = q<HTMLElement>("[data-sun-haze]")[0];
  const letters = q<HTMLElement>("[data-cloud-letter]");
  const clouds = q<HTMLElement>("[data-sky-cloud]");
  const headline = q<HTMLElement>("[data-cloud-headline]")[0];
  // Every cloud's light source (letters and sky clouds share them).
  const lights = Array.from(document.querySelectorAll<SVGFEDistantLightElement>("[data-sun-light]"));
  if (!sky || !sun || !core || !bloom || !haze) return () => {};
  const stage = sky.closest("[data-journey-stage]");
  const cleanups: (() => void)[] = [];

  /* ---------- sunrise ---------- */
  // Start hidden deep inside the large cloud, wherever the layout put it.
  const bank = q<HTMLElement>("[data-sun-bank]")[0];
  const s0 = sun.getBoundingClientRect();
  const b0 = bank?.getBoundingClientRect();
  const fromX = b0 ? b0.left + b0.width * 0.52 - (s0.left + s0.width / 2) : -70;
  const fromY = b0 ? b0.top + b0.height * 0.64 - (s0.top + s0.height / 2) : 120;
  const light = { rise: 0, cover: 0 };

  // Two eases on two axes draw a natural arc: it climbs first, then leans
  // over to the right and slows into place.
  tl.fromTo(sun, { y: fromY }, { y: 0, duration: 7, ease: "power2.out" }, 0.3)
    .fromTo(sun, { x: fromX }, { x: 0, duration: 7, ease: "sine.inOut" }, 0.3)
    .fromTo(light, { rise: 0 }, { rise: 1, duration: 5.5, ease: "sine.inOut" }, 1.2)
    .fromTo(q("[data-sun-bank]"), { x: 24 }, { x: 0, duration: 7, ease: "sine.out" }, 0);

  // Evolving light: each slow drift picks its next target at random, so the
  // bloom and the shafts never repeat a loop.
  const wander = (el: HTMLElement, vars: () => gsap.TweenVars) => {
    let tween: gsap.core.Tween | null = null;
    const step = () => (tween = gsap.to(el, { ...vars(), ease: "sine.inOut", onComplete: step }));
    step();
    cleanups.push(() => tween?.kill());
  };
  wander(bloom, () => ({ scale: rand(0.97, 1.05), duration: rand(6, 11) }));
  wander(haze, () => ({ opacity: rand(0.4, 0.68), duration: rand(5, 9) }));
  gsap.to(haze, { rotation: 360, duration: 300, repeat: -1, ease: "none" });

  /* ---------- clouds drift with the wind; light follows the sun ---------- */
  const heroW = () => hero.clientWidth;
  const drift = clouds.map((el) => ({ el, x: 0, speed: parseFloat(el.dataset.speed || "1"), veil: el.hasAttribute("data-veil") }));
  const setX = drift.map((d) => gsap.quickSetter(d.el, "x", "px"));
  // Start the wisp just to the left of the sun so it crosses it about half a minute in.
  const placeVeil = () => {
    const v = drift.find((d) => d.veil);
    if (!v) return;
    const s = core.getBoundingClientRect(), r = v.el.getBoundingClientRect();
    v.x = s.left - r.right - 260;
  };
  placeVeil();

  // Light the clouds from wherever the sun is: as it climbs out of the bank
  // the light swings round and rises from a low glancing angle. Stepped,
  // because each change relights every cloud.
  let az = NaN, el = NaN, settled = false;
  const aimLight = () => {
    // Only while the sun climbs: afterwards the light is fixed, so scrolling
    // (which moves the sun a little for parallax) never relights the clouds.
    if (!headline || !lights.length || settled) return;
    const h = headline.getBoundingClientRect(), s = core.getBoundingClientRect();
    // On the homepage the sky holds still while the headline scrolls away: measure as if it hadn't.
    const held = stage ? stage.getBoundingClientRect().top - hero.getBoundingClientRect().top : 0;
    const a = (Math.atan2(s.top - held + s.height / 2 - (h.top + h.height * 0.45), s.left + s.width / 2 - (h.left + h.width * 0.5)) * 180) / Math.PI;
    const e = 24 + 26 * light.rise;
    if (Math.abs(a - az) < 3 && Math.abs(e - el) < 3) return;
    az = a;
    el = e;
    lights.forEach((l) => {
      l.setAttribute("azimuth", a.toFixed(1));
      l.setAttribute("elevation", (l.hasAttribute("data-sheen") ? e + 6 : e).toFixed(1));
    });
  };
  cleanups.push(() =>
    lights.forEach((l) => {
      l.setAttribute("azimuth", "-22");
      l.setAttribute("elevation", l.hasAttribute("data-sheen") ? "54" : "48");
    }),
  );

  let last = gsap.ticker.time;
  let shown = -1;
  // Off screen, the sky holds still (and costs nothing).
  let visible = true;
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(hero);
  cleanups.push(() => io.disconnect());
  const tick = (time: number) => {
    const dt = Math.min(0.1, time - last);
    last = time;
    if (!visible) return;
    const w = wind.at(time, 0.5);
    const W = heroW();
    drift.forEach((d, i) => {
      d.x += dt * 7 * d.speed * (0.6 + w);
      const r = d.el.getBoundingClientRect();
      const left = r.left - hero.getBoundingClientRect().left;
      if (left > W + 30) d.x -= W + r.width + 60;
      setX[i](d.x);
    });

    // How much of the sun does the wisp hide right now?
    const v = drift.find((d) => d.veil);
    if (v) {
      const s = core.getBoundingClientRect(), r = v.el.getBoundingClientRect();
      // The cloud's drawing has padding around it; use its body.
      const bx0 = r.left + r.width * 0.1, bx1 = r.right - r.width * 0.1, by0 = r.top + r.height * 0.28, by1 = r.bottom - r.height * 0.28;
      const ox = Math.max(0, Math.min(s.right, bx1) - Math.max(s.left, bx0)) / s.width;
      const oy = Math.max(0, Math.min(s.bottom, by1) - Math.max(s.top, by0)) / s.height;
      light.cover += (Math.min(1, ox * oy * 1.4) - light.cover) * Math.min(1, dt * 3);
    }
    const sunlight = 0.08 + 0.92 * light.rise * (1 - 0.5 * light.cover);
    // Step in small increments: each change repaints the sunlit layers.
    if (Math.abs(sunlight - shown) > 0.03 || (sunlight > 0.995 && shown < 0.995)) {
      shown = sunlight;
      hero.style.setProperty("--sunlight", sunlight.toFixed(3));
    }
    aimLight();
    if (light.rise >= 1 && !Number.isNaN(az)) settled = true;
    const b = (0.12 + 0.88 * light.rise * (1 - 0.6 * light.cover)).toFixed(3);
    if (bloom.style.opacity !== b) bloom.style.opacity = b;
  };
  hero.style.setProperty("--sunlight", "0.08");
  bloom.style.opacity = "0.12";
  gsap.ticker.add(tick);
  cleanups.push(() => {
    gsap.ticker.remove(tick);
    hero.style.removeProperty("--sunlight");
    bloom.style.removeProperty("opacity");
  });

  /* ---------- cloud lettering ---------- */
  tl.from(
    letters,
    { opacity: 0, scale: 0.86, y: 14, transformOrigin: "50% 65%", duration: 1.3, ease: "power2.out", stagger: 0.03 },
    0.2,
  );
  tl.add(() => {
    letters.forEach((el) => {
      gsap.to(el, {
        y: rand(-3.5, -1.5),
        rotation: rand(-0.9, 0.9),
        transformOrigin: "50% 65%",
        duration: rand(3, 5.2),
        delay: rand(0, 1.5),
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
      // The cloud inside each letter keeps churning on its own clock:
      // a slow swell and settle, too small to blur the letterform.
      gsap.to(el, {
        scaleX: rand(1.012, 1.024),
        scaleY: rand(0.985, 0.994),
        x: rand(-1.2, 1.2),
        transformOrigin: "50% 70%",
        duration: rand(4.5, 7.5),
        delay: rand(0, 2),
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    });
  });

  return () => cleanups.forEach((fn) => fn());
}
