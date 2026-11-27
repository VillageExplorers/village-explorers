// Copies the approved, final logo files into the web app.
// The logo is never redrawn here: edit nothing in public/brand by hand.
// Source of truth: ../logo (logo system A, final 26 Nov 2026).
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const logo = join(here, "..", "..", "logo");
const web = join(here, "..");

const files = [
  ["production/svg/ve-horizontal-color.svg", "public/brand/ve-horizontal-color.svg"],
  ["production/svg/ve-horizontal-reversed.svg", "public/brand/ve-horizontal-reversed.svg"],
  ["production/svg/ve-stacked-color.svg", "public/brand/ve-stacked-color.svg"],
  ["production/svg/ve-symbol-color.svg", "public/brand/ve-symbol-color.svg"],
  ["production/svg/ve-symbol-reversed.svg", "public/brand/ve-symbol-reversed.svg"],
  ["production/png/ve-stacked-color-800w.png", "public/brand/ve-stacked-color-800w.png"],
  ["favicons/favicon.ico", "app/favicon.ico"],
  ["favicons/favicon-48.svg", "app/icon.svg"],
  ["production/png/ve-symbol-color-256w.png", "app/apple-icon.png"],
];

for (const [from, to] of files) {
  mkdirSync(dirname(join(web, to)), { recursive: true });
  copyFileSync(join(logo, from), join(web, to));
  console.log(`copied ${from} -> ${to}`);
}
