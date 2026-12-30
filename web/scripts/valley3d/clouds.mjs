/*
  The clouds you fall through in 3D: the hero's own cumulus banks, saved as
  pictures (public/journey/cloud-*.webp). Needs the site running on :4500,
  Playwright, and Python with Pillow.

      node scripts/valley3d/clouds.mjs
*/
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 1 });
await page.goto(process.env.SITE ?? "http://localhost:4500");
await page.waitForSelector("#ve-cb-1", { state: "attached" });
const PAD = 34;
for (const [id, w] of [["1", 270], ["2", 240], ["3", 260], ["4", 250]]) {
  const png = `/tmp/cloud-${id}.png`;
  await page.evaluate(([id, w, PAD]) => {
    document.getElementById("cloud-shot")?.remove();
    const box = document.createElement("div");
    box.id = "cloud-shot";
    box.style.cssText = "position:fixed;inset:0;z-index:99999";
    box.innerHTML = `<svg width="960" viewBox="${-PAD} ${-PAD} ${w + PAD * 2} ${100 + PAD * 2}"><g filter="url(#ve-day-deck)"><rect x="${-PAD}" y="${-PAD}" width="${w + PAD * 2}" height="${100 + PAD * 2}" fill="none"/><use href="#ve-cb-${id}"/></g></svg>`;
    document.body.append(box);
    for (const el of document.body.children) if (el !== box && !el.querySelector("#ve-cb-1")) el.style.display = "none";
    document.documentElement.style.background = document.body.style.background = "transparent";
    document.querySelectorAll("header, footer, main").forEach((el) => (el.style.opacity = "0"));
  }, [id, w, PAD]);
  await page.waitForTimeout(400);
  await page.locator("#cloud-shot svg").screenshot({ path: png, omitBackground: true });
  execFileSync("python3", ["-c", `from PIL import Image; Image.open('${png}').save('public/journey/cloud-${id}.webp', quality=84)`]);
}
await browser.close();
