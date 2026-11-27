// Visual review capture: full-page and section screenshots of a page at
// desktop, tablet and mobile widths, using headless Chrome over CDP.
// Usage: node scripts/review-shots.mjs <outDir> [url]
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const outDir = process.argv[2];
const url = process.argv[3] ?? "http://localhost:4500/";
if (!outDir) throw new Error("usage: node scripts/review-shots.mjs <outDir> [url]");
mkdirSync(outDir, { recursive: true });

const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find(existsSync);
const port = 9333;
const profile = join(tmpdir(), `ve-review-${Date.now()}`);
const proc = spawn(CHROME, [`--headless=new`, `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try {
    target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
  } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
});
const send = (method, params = {}) =>
  new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, (m) => (m.error ? rej(new Error(m.error.message)) : res(m.result)));
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result.value;

const sizes = [
  { name: "desktop-1440", width: 1440, height: 900, scale: 1, mobile: false },
  { name: "tablet-768", width: 768, height: 1024, scale: 1, mobile: false },
  { name: "mobile-390", width: 390, height: 844, scale: 2, mobile: true },
];
const sections = {
  hero: "section[aria-labelledby=hero-title]",
  "sample-activity": "#sample-activity",
  founders: "#founders",
  membership: "#memberships",
  footer: "footer",
};

await send("Page.enable");
const report = {};
for (const s of sizes) {
  await send("Emulation.setDeviceMetricsOverride", { width: s.width, height: s.height, deviceScaleFactor: s.scale, mobile: s.mobile });
  await send("Page.navigate", { url });
  await sleep(2500);
  await evaluate("document.fonts.ready.then(() => true)");
  const info = await evaluate(`(() => {
    const out = { height: document.documentElement.scrollHeight, overflow: document.documentElement.scrollWidth > innerWidth, rects: {} };
    const sel = ${JSON.stringify(sections)};
    for (const [k, q] of Object.entries(sel)) {
      const el = document.querySelector(q);
      const r = el.getBoundingClientRect();
      // Include the hill curve that rises above each section.
      const top = Math.max(0, r.top + scrollY - (k === "hero" ? 0 : 60));
      out.rects[k] = { x: 0, y: top, width: innerWidth, height: r.bottom + scrollY - top };
    }
    return out;
  })()`);
  report[s.name] = { height: info.height, horizontalOverflow: info.overflow };
  // Sticky header would repeat in crops; hide it for section shots only.
  const shoot = async (file, clip) => {
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { ...clip, scale: 1 } });
    writeFileSync(join(outDir, file), Buffer.from(data, "base64"));
  };
  await shoot(`${s.name}-full.png`, { x: 0, y: 0, width: s.width, height: info.height });
  for (const [k, rect] of Object.entries(info.rects)) await shoot(`${s.name}-${k}.png`, rect);
}
writeFileSync(join(outDir, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
ws.close();
proc.kill();
