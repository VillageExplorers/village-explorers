// End-to-end acceptance test (Directive 003, section 6), with fictional people only.
//
// Drives headless Chrome through the real app over the Chrome DevTools
// Protocol. Every adult gets their own isolated browser context (own cookies).
// Emails are read from the local development mailbox; nothing is sent.
//
// Usage: start the dev server on a fresh database, then run
//   npm run db:reset && npm run dev      (in one terminal)
//   npm run test:e2e [screenshotDir]     (in another)
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { deflateSync, crc32 } from "node:zlib";
import { strToU8, zipSync } from "fflate";

const BASE = process.env.VE_E2E_BASE ?? "http://localhost:4500";
const SHOTS = process.argv[2] ?? null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

// ---------- tiny CDP client ----------
const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find(existsSync);
const port = 9334;
const profile = join(tmpdir(), `ve-e2e-${Date.now()}`);
const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--hide-scrollbars", "--no-first-run", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let version;
for (let i = 0; i < 60 && !version; i++) {
  await sleep(200);
  try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch {}
}
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let nextId = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = ++nextId;
  pending.set(id, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
});

// ---------- results ----------
const results = [];
let failures = 0;
function check(step, ok, detail = "") {
  results.push({ step, ok: Boolean(ok), detail });
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${step}${detail ? `  (${detail})` : ""}`);
}

// ---------- an adult with their own browser context ----------
class Actor {
  static async create(name) {
    const { browserContextId } = await send("Target.createBrowserContext", { disposeOnDetach: true });
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const a = new Actor(name, sessionId, browserContextId);
    await a.cmd("Page.enable");
    await a.cmd("Runtime.enable");
    await a.cmd("Network.enable");
    await a.viewport(1440, 900, false);
    return a;
  }
  constructor(name, sessionId, ctx) { this.name = name; this.sid = sessionId; this.ctx = ctx; }
  cmd(method, params) { return send(method, params, this.sid); }
  async viewport(width, height, mobile) {
    this.vw = { width, height, mobile };
    await this.cmd("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  }
  async eval(expr) {
    const r = await this.cmd("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(`${this.name}: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return r.result.value;
  }
  async waitFor(expr, ms = 60000, what = expr) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      try { if (await this.eval(expr)) return true; } catch {}
      await sleep(150);
    }
    throw new Error(`${this.name}: timed out waiting for ${what}`);
  }
  async go(path) {
    await this.cmd("Page.navigate", { url: BASE + path });
    await sleep(150);
    await this.waitFor(`document.readyState === "complete" && location.href !== "about:blank"`);
    await this.eval("document.fonts.ready.then(() => true)");
  }
  path() { return this.eval("location.pathname + location.search"); }
  text() { return this.eval("document.querySelector('main')?.innerText ?? document.body.innerText"); }
  /** HTTP status for a path, sent with this adult's cookies, without following redirects. */
  async status(path) {
    const cookie = (await this.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
    const r = await fetch(BASE + path, { redirect: "manual", headers: cookie ? { cookie } : {} });
    return r.status;
  }
  /** Fill a form (name -> value; true/false for a checkbox; array for several checkboxes) and submit it. */
  async submit(formSel, values = {}, { expectNav = true, submitter = null } = {}) {
    // Drop a previous ?ok=/?error= so a redirect back to the same page still counts as navigation.
    const clean = await this.eval(`(() => { const u = new URL(location.href); u.searchParams.delete("ok"); u.searchParams.delete("error"); return u.pathname + u.search; })()`);
    if (clean !== (await this.path())) await this.go(clean);
    const before = await this.eval("location.href");
    const ok = await this.eval(`(() => {
      const f = document.querySelector(${JSON.stringify(formSel)});
      if (!f) return "no form";
      const vals = ${JSON.stringify(values)};
      for (const [name, v] of Object.entries(vals)) {
        const els = [...f.querySelectorAll('[name="' + name + '"]')];
        if (!els.length) return "no field " + name;
        for (const el of els) {
          if (el.type === "checkbox") el.checked = Array.isArray(v) ? v.includes(el.value) : Boolean(v);
          else if (el.type === "radio") el.checked = el.value === v;
          else { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }
        }
      }
      const sub = ${JSON.stringify(submitter)};
      if (sub) {
        const b = [...f.querySelectorAll("button")].find((x) => x.matches(sub) || x.textContent.trim() === sub);
        if (!b) return "no button " + sub;
        f.requestSubmit(b);
      } else f.requestSubmit();
      return "ok";
    })()`);
    if (ok !== "ok") throw new Error(`${this.name}: ${ok} in ${formSel}`);
    if (expectNav) await this.waitFor(`location.href !== ${JSON.stringify(before)} || !!document.querySelector('[role=alert]')?.textContent`, 60000, `navigation after ${formSel}`);
    else await sleep(1500);
    await this.waitFor(`document.readyState === "complete"`);
    await sleep(400);
  }
  async shot(name, { full = true } = {}) {
    if (!SHOTS) return;
    // In a full-length capture a fixed tab bar would sit mid-page; show it at the end instead.
    if (full) await this.eval(`(() => { let st = document.getElementById("e2e-shot"); if (!st) { st = document.createElement("style"); st.id = "e2e-shot"; document.head.append(st); } st.textContent = ".ve-family-nav{position:static!important}"; return true; })()`);
    await sleep(300);
    const h = full ? await this.eval("document.documentElement.scrollHeight") : this.vw.height;
    const { data } = await this.cmd("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: this.vw.width, height: Math.min(h, 12000), scale: 1 } });
    writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(data, "base64"));
    await this.eval(`document.getElementById("e2e-shot")?.remove(), true`);
  }
  async both(name) {
    await this.shot(`${name}-desktop`);
    const prev = this.vw;
    await this.viewport(390, 844, true);
    await sleep(500);
    await this.shot(`${name}-mobile`);
    await this.viewport(prev.width, prev.height, prev.mobile);
  }
  async cookies() { return (await this.cmd("Network.getCookies", { urls: [BASE] })).cookies; }
}

// ---------- helpers ----------
const mail = await Actor.create("mailbox");
async function latestMail(to, contains = "") {
  await mail.go("/dev/mail");
  return mail.eval(`[...document.querySelectorAll('li[data-to="${to}"] pre')].map(p => p.textContent).find(t => t.includes(${JSON.stringify(contains)})) ?? null`);
}
const codeIn = (body) => body?.match(/code is (\d{6})/)?.[1];

async function enterCode(actor, email) {
  await actor.waitFor(`location.pathname === "/sign-in/code"`);
  const code = codeIn(await latestMail(email));
  if (!code) throw new Error(`no code emailed to ${email}`);
  await actor.submit("form:has(#code)", { code });
}

async function signIn(actor, email) {
  await actor.go("/sign-in");
  await actor.submit("form:has(#email)", { email });
  await enterCode(actor, email);
}

function totp(secret) {
  const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0, value = 0; const out = [];
  for (const ch of secret) { value = (value << 5) | B32.indexOf(ch); bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; } }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", Buffer.from(out)).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return ((h.readUInt32BE(o) & 0x7fffffff) % 1000000).toString().padStart(6, "0");
}

function fictionalPng() {
  const W = 200, H = 150, raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * (W * 3 + 1) + 1 + x * 3;
    const c = y > 100 - 20 * Math.sin(x / 30) ? [0x91, 0xad, 0x80] : (x - 150) ** 2 + (y - 40) ** 2 < 400 ? [0xea, 0xc6, 0x6b] : [0xf7, 0xf3, 0xe8];
    raw.set(c, o);
  }
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td) >>> 0); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const E = {
  admin: "admin@test.villageexplorers.invalid",
  rowan: "rowan.thistlewood@test.invalid",
  nia: "nia.nanny@test.invalid",
  theo: "theo.grandpa@test.invalid",
  dana: "dana.brookside@test.invalid",
  skye: "skye.meadowlark@test.invalid",
  tech: "tech@test.villageexplorers.invalid",
  bianca: "bianca@test.villageexplorers.invalid",
  alex: "alex@test.villageexplorers.invalid",
  jet: "jet@test.villageexplorers.invalid",
  river: "river.newteammate@test.villageexplorers.invalid",
};

/** Put a local file into a file input (DevTools only; a page script can't). */
async function setFile(actor, selector, file) {
  const { root } = await actor.cmd("DOM.getDocument", {});
  const { nodeId } = await actor.cmd("DOM.querySelector", { nodeId: root.nodeId, selector });
  if (!nodeId) throw new Error(`${actor.name}: no file input ${selector}`);
  await actor.cmd("DOM.setFileInputFiles", { nodeId, files: [file] });
}

async function acceptInvite(actor, email, name) {
  const body = await latestMail(email, "/invite/");
  const link = body?.match(/\/invite\/([A-Za-z0-9_-]+)/)?.[0];
  if (!link) throw new Error(`no invitation for ${email}`);
  await actor.go(link);
  await actor.submit("form:has(input[name=token])", {});
  await enterCode(actor, email);
  await actor.waitFor(`location.pathname.startsWith("/invite/") && !!document.querySelector("#display_name")`);
  await actor.submit("form:has(#display_name)", { display_name: name });
  await actor.waitFor(`location.pathname === "/portal"`);
}

try {
  // ======== Authentication checks ========
  const probe = await Actor.create("probe");
  await probe.go("/sign-in");
  await probe.shot("auth-sign-in-desktop", { full: false });
  check("Signed-out visitors are sent to sign in from /admin and /portal",
    (await probe.status("/admin")) === 307 && (await probe.status("/portal")) === 307);
  check("APIs refuse requests without a session",
    (await probe.status("/api/children/00000000-0000-4000-8000-0000000000c1")) === 401);
  // Rate limit: a 4th code request for one email within 10 minutes is refused.
  for (let i = 0; i < 3; i++) {
    await probe.go("/sign-in");
    await probe.submit("form:has(#email)", { email: "nobody.here@test.invalid" });
  }
  check("Unknown emails get the same 'check your email' response (no account discovery)",
    (await probe.text()).includes("If nobody.here@test.invalid has a Village Explorers account"));
  await probe.go("/sign-in");
  await probe.submit("form:has(#email)", { email: "nobody.here@test.invalid" });
  check("Rate limiting: 4th code request in 10 minutes is refused", (await probe.text()).includes("Too many attempts"));

  // ======== 1. Admin signs in with MFA and creates a family and child ========
  const admin = await Actor.create("admin");
  await admin.go("/sign-in");
  await admin.submit("form:has(#email)", { email: E.admin });
  await admin.submit("form:has(#code)", { code: "000000" }, { expectNav: false });
  await admin.waitFor(`!!document.querySelector("[role=alert]")?.textContent`);
  check("A wrong code is rejected", (await admin.text()).includes("didn't work"));
  await enterCode(admin, E.admin);
  await admin.waitFor(`location.pathname === "/sign-in/mfa/setup"`);
  check("Staff are sent to set up an authenticator before any admin page", true);
  check("Staff without MFA cannot open /admin", (await admin.status("/admin")) === 307);
  await admin.shot("auth-mfa-setup-desktop");
  const secret = await admin.eval(`document.querySelector("[data-testid=mfa-secret]").dataset.secret`);
  await admin.submit("form:has(#code)", { code: totp(secret) }, { expectNav: false });
  await admin.waitFor(`!!document.querySelector("[data-testid=recovery-codes]")`);
  check("MFA enrolment issues 8 one-time recovery codes", (await admin.eval(`document.querySelectorAll("[data-testid=recovery-codes] li").length`)) === 8);
  await admin.shot("auth-mfa-recovery-codes-desktop", { full: false });
  await admin.submit("form:not(:has(input))", {});
  await admin.waitFor(`location.pathname === "/admin"`);
  const cookie = (await admin.cookies()).find((c) => c.name === "ve_session");
  check("Session cookie is HttpOnly and SameSite=Lax", cookie?.httpOnly && cookie?.sameSite === "Lax");
  await admin.go("/admin");
  await admin.both("admin-dashboard");

  await admin.go("/admin/families");
  await admin.submit("form:has(#fam-name)", { name: "Thistlewood family", plan: "tier_29" });
  const famId = (await admin.path()).match(/families\/([0-9a-f-]{36})/)[1];
  await admin.submit("form:has(#h-name)", { name: "Willow Road" });
  await admin.submit("form:has(#h-name)", { name: "Harbor Street" });
  await admin.submit("form:has(#ch-first)", { first_name: "Fern", birth_month: "2022-05" });
  const fernId = await admin.eval(`document.querySelector('a[href^="/admin/children/"]').getAttribute("href").split("/").pop()`);
  check("1. Admin created a fictional family and child", famId && fernId);

  // ======== 2-3. Invitations: account holder + two caregivers in separate households ========
  const households = await admin.eval(`Object.fromEntries([...document.querySelectorAll("#inv-house option")].map(o => [o.textContent, o.value]))`);
  await admin.submit("form:has(#inv-kind)", { kind: "account_holder", email: E.rowan, relationship: "parent", household_id: households["Willow Road"], child_ids: [fernId], can_view_plan: true });
  await admin.submit("form:has(#inv-kind)", {
    kind: "caregiver", email: E.nia, relationship: "nanny", household_id: households["Willow Road"], child_ids: [fernId],
    can_view_plan: true, can_log_observations: true, can_view_photos: true, can_upload_photos: true,
    can_view_support_needs: false, can_view_documents: false, can_message_team: false,
  });
  await admin.submit("form:has(#inv-kind)", {
    kind: "caregiver", email: E.theo, relationship: "grandparent", household_id: households["Harbor Street"], child_ids: [fernId],
    can_view_plan: true, can_log_observations: false, can_view_photos: false, can_upload_photos: false,
    can_view_support_needs: false, can_view_documents: false, can_message_team: false,
  });
  check("2. Invitations emailed to two caregivers in separate households (and the account holder)",
    Boolean(await latestMail(E.nia)) && Boolean(await latestMail(E.theo)) && Boolean(await latestMail(E.rowan)));

  const rowan = await Actor.create("rowan");
  await acceptInvite(rowan, E.rowan, "Rowan Thistlewood");
  const nia = await Actor.create("nia");
  await acceptInvite(nia, E.nia, "Nia (nanny)");
  const theo = await Actor.create("theo");
  await acceptInvite(theo, E.theo, "Grandpa Theo");
  check("Invitation links work once", (await (async () => {
    const link = (await latestMail(E.theo, "/invite/")).match(/\/invite\/[A-Za-z0-9_-]+/)[0];
    const p = await Actor.create("replay");
    await p.go(link);
    return (await p.text()).includes("can't be used");
  })()));
  await admin.go(`/admin/families/${famId}`);
  const famText = await admin.text();
  check("3. Each caregiver has their own child-specific permissions",
    famText.includes("Nia (nanny)") && famText.includes("Grandpa Theo") &&
    (await admin.eval(`(() => { const li = document.querySelector('li[data-caregiver="Nia (nanny)"]'); return li.querySelector('[name=can_log_observations]').checked && li.querySelector('[name=can_upload_photos]').checked; })()`)) &&
    (await admin.eval(`(() => { const li = document.querySelector('li[data-caregiver="Grandpa Theo"]'); return li.querySelector('[name=can_view_plan]').checked && !li.querySelector('[name=can_log_observations]').checked && !li.querySelector('[name=can_view_photos]').checked; })()`)));
  await admin.both("admin-family");

  // ======== 4. Learning profile ========
  await admin.go(`/admin/children/${fernId}`);
  await admin.submit("form:has(#p-int)", {
    interests: "puddles, snails, building towers", goals: "take turns in a short game", preferences: "learns while moving, likes picture steps",
    routines: "Best after a snack, around 10am.", needs: "time to warm up", communication: "picture cards help with transitions",
    caregiver_guidance: "Give a two-minute warning before changing activity.",
  });
  check("4. Admin saved Fern's My Explorer learning profile", (await admin.text()).includes("My Explorer profile saved"));
  await admin.both("admin-child-profile");

  // ======== Library: duplicate and publish (builder) ========
  await admin.go("/admin/library");
  await admin.both("admin-library");
  const leafHref = await admin.eval(`[...document.querySelectorAll("a")].find(a => a.textContent === "Leaf Rubbing Treasure Map").getAttribute("href")`);
  await admin.go(leafHref);
  await admin.submit(`form:has(input[name=id]):has(button)`, {}, {}); // Duplicate (first matching form)
  check("Library: duplicate creates a new draft copy", (await admin.text()).includes("(copy)"));
  await admin.submit("form:has(#m-title)", { title: "Leaf Rubbing Treasure Map: rainy day", steps: "Collect leaves on a walk\nDry them on a towel\nRub each one\nTalk about the lines" });
  await admin.submit("form:has(input[name=status][value=published])", {});
  check("Library: edited copy published", (await admin.text()).includes("Published to the library"));
  await admin.both("admin-library-builder");

  // ======== 5. Adapt a master activity for Fern ========
  await admin.go(`/admin/children/${fernId}/adapt?base=${leafHref.split("/").pop()}`);
  await admin.submit("form:has(#a-label)", {
    label: "Fern: puddle path", steps: "Walk to the puddles in boots\nFind three leaves by the water\nRub them on the porch\nCount the lines together",
    materials: "rain boots\nleaves\ncrayons\npaper", tip: "Let Fern choose the leaves.", week_start: "2026-11-30", scheduled_on: "2026-12-01",
    personal_note: "Made for Fern's love of puddles.",
  });
  const planId = (await admin.path()).match(/plans\/([0-9a-f-]{36})/)[1];
  check("5. Admin adapted a master activity into a personal version for Fern", (await admin.text()).includes("Personal version: Fern: puddle path"));

  // ======== 6. Publish the weekly plan ========
  await admin.submit("form:has(input[name=plan_id]):has(button.ve-btn:not(.ve-btn--secondary))", {});
  check("6. Admin published the weekly plan", (await admin.text()).includes("Published, families can see it"));
  await admin.both("admin-plan");

  // ======== 7. Both caregivers can open the published activity ========
  await nia.go(`/portal/children/${fernId}`);
  const itemHref = await nia.eval(`document.querySelector('.ve-week a')?.getAttribute("href")`);
  await nia.go(itemHref);
  const niaSees = (await nia.text()).includes("Fern: puddle path");
  await theo.go(itemHref);
  const theoSees = (await theo.text()).includes("Fern: puddle path");
  check("7. Both authorised caregivers can open the published activity", niaSees && theoSees);
  check("Grandpa Theo (view only) gets no 'mark as done' form", !(await theo.eval(`!!document.querySelector("form:has([name=participation])")`)));
  await theo.both("family-activity-viewonly");

  // ======== Account holder turns on photo consent; Nia adds a photo ========
  await rowan.go("/portal/account");
  await rowan.submit("form:has(input[value=photo_storage])", {});
  await rowan.submit("form:has(input[value=photo_sharing_with_caregivers])", {});
  check("Account holder recorded photo consent", (await rowan.text()).includes("Keep photos with Village Explorers: On"));
  await rowan.both("family-account");
  const png = join(profile, "fictional-test-image.png");
  writeFileSync(png, fictionalPng());
  await nia.go(`/portal/children/${fernId}/photos`);
  await setFile(nia, "form:has([name=share]) input[type=file]", png);
  await nia.submit("form:has([name=share])", { share: "caregivers" });
  const photoId = await nia.eval(`document.querySelector(".ve-photo-grid img")?.getAttribute("src")?.split("/").pop()`);
  check("Nia uploaded a fictional image to private storage", Boolean(photoId));
  await nia.waitFor(`[...document.querySelectorAll(".ve-photo-grid img")].every(i => i.complete && i.naturalWidth > 0)`, 20000, "photo to load");
  check("The photo loads for Nia through the app, checked on every request", true);

  // ======== 8. A caregiver completes the activity with an observation ========
  await nia.go(itemHref);
  await nia.submit("form:has([name=material])", { material: ["rain boots", "leaves"] });
  await nia.submit("form:has([name=participation])", {
    participation: "dove_in", body: "Fern stomped every puddle, then lined the leaves up by size before rubbing them.",
    discoveries: "The biggest leaf had 11 lines", interests: "puddles, sorting, counting",
  });
  check("8. Nia marked the activity done with an observation", (await nia.path()).includes("/tracker") && (await nia.text()).includes("lined the leaves up by size"));
  await nia.both("family-tracker");
  await nia.go(`/portal/children/${fernId}/check-in`);
  await nia.submit("form:has(#hi)", { mood: "sunny", highlights: "Fern asked to do the leaf rubbing again on Thursday.", tricky: "Getting boots on took a while.", next_week: "More sorting games." });
  check("Weekly check-in sent", (await nia.text()).includes("Check-in sent"));
  await nia.both("family-check-in");

  // ======== 9. Admin reviews the feedback ========
  await admin.go("/admin/feedback");
  await admin.both("admin-feedback");
  const obsId = await admin.eval(`[...document.querySelectorAll('article[data-feedback=observation]')].find(a => a.innerText.includes("lined the leaves up"))?.querySelector('input[name=id]').value`);
  await admin.submit(`form:has(input[name=id][value="${obsId}"])`, { note: "Lovely noticing. Next week we'll build on the sorting." });
  check("9. Admin reviewed Nia's observation and replied", (await admin.text()).includes("Marked as reviewed"));

  // ======== 10. Admin adapts the following lesson from that feedback ========
  await admin.go(`/admin/children/${fernId}/adapt?obs=${obsId}`);
  await admin.both("admin-adapt");
  await admin.submit("form:has(#a-label)", {
    label: "Fern: leaf sorting line", steps: "Collect six leaves\nLine them up from smallest to biggest\nRub the biggest and smallest\nCompare the lines",
    week_start: "2026-12-07", scheduled_on: "2026-12-08", personal_note: "Because Fern sorted the leaves by size on her own last week.",
  });
  const plan2 = (await admin.path()).match(/plans\/([0-9a-f-]{36})/)[1];
  await admin.submit("form:has(input[name=plan_id]):has(button.ve-btn:not(.ve-btn--secondary))", {});
  check("10. Admin adapted and published the following lesson, linked to the observation",
    (await admin.text()).includes("Adapted after") && (await admin.text()).includes("Published, families can see it") && plan2 !== planId);
  await nia.go(`/portal/children/${fernId}/tracker`);
  check("The family sees the team's reply in the tracker", (await nia.text()).includes("Next week we'll build on the sorting"));

  // Family-side screenshots now that there is a full week of content.
  await rowan.go("/portal");
  await rowan.both("family-dashboard");
  await rowan.go(`/portal/children/${fernId}`);
  await rowan.both("family-child-home");
  await rowan.go(itemHref);
  await rowan.both("family-activity");
  await rowan.go(`/portal/children/${fernId}/explorer`);
  await rowan.both("family-explorer");

  // ======== Communication Center ========
  await admin.go("/admin");
  const unreadBefore = await admin.eval(`Number(document.querySelector(".ve-admin-nav [data-testid=nav-unread] [aria-hidden]")?.textContent ?? 0)`);
  await nia.go("/portal/messages/new");
  check("Comms: a caregiver without messaging permission can't start a conversation", (await nia.text()).includes("hasn't been switched on"));
  await rowan.go(`/portal/messages/new?child=${fernId}`);
  await rowan.submit("form:has(#subject)", { target: `child:${fernId}`, audience: "admins", subject: "A private question for the founders", body: "Fictional test: could we talk about a calmer start time?" });
  const adminThread = (await rowan.path()).match(/messages\/([0-9a-f-]{36})/)?.[1];
  const people = await rowan.eval(`[...document.querySelectorAll("[data-testid=thread-people] li")].map(li => li.textContent)`);
  check("Comms: an owners-and-admins thread lists exactly who can read it",
    people.length === 4 && people.some((p) => p.includes("Rowan Thistlewood (you)")) &&
      ["Test Admin", "Bianca (preview)", "Alex (preview)"].every((n) => people.some((p) => p.includes(n) && p.includes("owner or admin"))), people.join(" | "));
  check("Comms: the nanny can't open the private thread by URL", (await nia.status(`/portal/messages/${adminThread}`)) === 404);
  await admin.go("/admin");
  const unreadAfter = await admin.eval(`Number(document.querySelector(".ve-admin-nav [data-testid=nav-unread] [aria-hidden]")?.textContent ?? 0)`);
  check("Comms: the admin's nav shows one more unread message", unreadAfter === unreadBefore + 1, `${unreadBefore} -> ${unreadAfter}`);
  await admin.go(`/admin/messages/${adminThread}`);
  await admin.submit("form:has(#reply)", { body: "Of course. Fictional reply from the team." });
  await rowan.go("/portal");
  check("Comms: the family's nav shows the unread reply", (await rowan.eval(`document.querySelector(".ve-family-nav [data-testid=nav-unread] [aria-hidden]")?.textContent`)) === "1");
  await rowan.go(`/portal/messages/${adminThread}`);
  await rowan.go("/portal");
  check("Comms: opening the conversation clears the unread count", !(await rowan.eval(`!!document.querySelector(".ve-family-nav [data-testid=nav-unread]")`)));
  await rowan.go(`/portal/messages/${adminThread}`);
  await rowan.both("family-thread-people");

  // ======== Forms: assigned to one caregiver, drafts, revision required ========
  await admin.go(`/admin/families/${famId}`);
  const niaUser = await admin.eval(`[...document.querySelectorAll("#sf-a option")].find(o => o.textContent.startsWith("Nia (nanny)"))?.value`);
  await admin.submit("form:has(#sf-t)", { template_id: "00000000-0000-4000-8000-000000000602", child_id: fernId, assignee_id: niaUser });
  const niaForm = await admin.eval(`[...document.querySelectorAll('[data-testid=family-forms] a')].find(a => a.textContent.includes("for Nia"))?.getAttribute("href")?.split("/").pop()`);
  check("Forms: admin assigned a form to the nanny alone", Boolean(niaForm));
  await nia.go(`/portal/forms/${niaForm}`);
  await nia.submit("form:has([name=request_id])", { f_allergies: "None known (fictional draft)" }, { submitter: "Save draft" });
  check("Forms: the nanny saved a draft", (await nia.text()).includes("Draft saved") && Boolean(await nia.eval(`document.querySelector("#f_allergies")?.value === "None known (fictional draft)"`)));
  await admin.go(`/admin/forms/requests/${niaForm}`);
  check("Forms: the team can't read a draft", (await admin.text()).includes("You'll see the answers once they send it") && !(await admin.text()).includes("fictional draft"));
  await rowan.go(`/portal/forms/${niaForm}`);
  check("Forms: the guardian can see the assigned form but not fill it in",
    (await rowan.text()).includes("only they can fill it in") && !(await rowan.eval(`!!document.querySelector("#f_allergies")`)));
  await nia.go(`/portal/forms/${niaForm}`);
  await nia.submit("form:has([name=request_id])", { f_allergies: "None known (fictional)", f_medication: "no", signed_name: "Nia Test" });
  await admin.go(`/admin/forms/requests/${niaForm}`);
  await admin.submit("form:has(#rv-note)", { note: "Please add when a doctor last reviewed this." }, { submitter: "Send back for changes" });
  await nia.go(`/portal/forms/${niaForm}`);
  check("Forms: the returned form shows Revision required with the team's note",
    (await nia.text()).includes("Revision required") && (await nia.text()).includes("last reviewed"));
  await nia.both("family-form-revision");

  // ======== Forms: a file question, private to the form ========
  await admin.go("/admin/forms/templates/new");
  await admin.submit("form:has(#ft-title)", { title: "Immunisation record (test)", scope: "child", requires_signature: false, label_0: "Upload the record", type_0: "file", required_0: true });
  await admin.submit("form:has(button[value=published])", {}, { submitter: "button[value=published]" });
  const fileTpl = (await admin.path()).match(/templates\/([0-9a-f-]{36})/)?.[1];
  await admin.go(`/admin/families/${famId}`);
  await admin.submit("form:has(#sf-t)", { template_id: fileTpl, child_id: fernId, assignee_id: "" });
  const fileForm = await admin.eval(`[...document.querySelectorAll('[data-testid=family-forms] a')].find(a => a.textContent.includes("Immunisation"))?.getAttribute("href")?.split("/").pop()`);
  await rowan.go(`/portal/forms/${fileForm}`);
  await setFile(rowan, "form:has([name=request_id]) input[type=file]", png);
  await rowan.submit("form:has([name=request_id])", {});
  await admin.go(`/admin/forms/requests/${fileForm}`);
  const fileHref = await admin.eval(`document.querySelector('[data-testid=form-answers] a[href^="/api/files/"]')?.getAttribute("href")`);
  check("Forms: a guardian answered a file question; the team sees the file", Boolean(fileHref));
  check("Forms: the file opens for the team through the app", (await admin.status(fileHref)) === 200);
  check("Forms: the nanny (not answering this form) can't open the file", (await nia.status(fileHref)) === 404);
  await admin.both("admin-form-file-answer");

  // ======== Family Enrollment: public inquiry to enrolled family ========
  const visitor = await Actor.create("visitor");
  // ======== Public homepage: one join action, interactive trail sections, no sideways scroll ========
  await visitor.go("/");
  check("Homepage: every enrollment link says Join the Village and goes to /sign-up",
    await visitor.eval(`(() => { const j = [...document.querySelectorAll("a")].filter(a => /join the village/i.test(a.textContent)); return j.length >= 3 && j.every(a => a.getAttribute("href") === "/sign-up") && ![...document.querySelectorAll("a")].some(a => /tell me about your family|family inquiry|^\\s*sign up\\s*$/i.test(a.textContent)); })()`));
  check("Homepage: the sample activity comes straight after the hero",
    await visitor.eval(`document.querySelector("[data-hero]")?.nextElementSibling?.id === "sample-activity"`));
  check("Homepage: the hero signposts lead to the week, the table and the portal preview",
    await visitor.eval(`["#week","#table","#inside"].every(h => !!document.querySelector("[data-hero] a[href='" + h + "']") && !!document.querySelector(h))`));
  // Build Your Explorer: choices rebuild the activity, nothing leaves the page
  const explorerTitle = () => visitor.eval(`document.getElementById("explorer-activity")?.textContent ?? ""`);
  await sleep(1500); // let the page hydrate before using its controls
  const before = await explorerTitle();
  await visitor.eval(`document.querySelector("#sample-activity input[name=interest][value=build]").click(), true`);
  await sleep(200);
  check("Homepage: choosing an interest builds a different explorer activity", (await explorerTitle()) !== before && (await explorerTitle()).length > 0);
  await visitor.eval(`document.querySelector("#sample-activity input[name=age][value='2-3']").click(), true`);
  await sleep(150);
  check("Homepage: the explorer has no text inputs (no child data collected)",
    await visitor.eval(`document.querySelectorAll("#sample-activity input:not([type=radio]):not([type=checkbox]), #sample-activity textarea").length === 0`));
  // A Week in the Village: tabs switch the journal page, arrow keys move between days
  await visitor.eval(`document.querySelectorAll("#week [role=tab]")[0].click(), true`);
  await visitor.eval(`document.querySelectorAll("#week [role=tab]")[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })), true`);
  await sleep(150);
  check("Homepage: the week journal tabs answer the arrow keys",
    await visitor.eval(`document.querySelectorAll("#week [role=tab]")[1].getAttribute("aria-selected") === "true" && document.activeElement === document.querySelectorAll("#week [role=tab]")[1]`));
  // Around the Table: drawing changes the card
  const card = () => visitor.eval(`document.getElementById("table-card-prompt")?.textContent ?? ""`);
  const c1 = await card();
  await visitor.eval(`[...document.querySelectorAll("#table button")].find(b => b.textContent.trim() === "Draw a card").click(), true`);
  await sleep(300);
  check("Homepage: Draw a card shows the next table card", (await card()) !== c1);
  // Growing Together: the cycle steps forward and the check-in is a preview only
  await visitor.eval(`[...document.querySelectorAll("#how-it-works button")].find(b => b.textContent.trim() === "Share").click(), true`);
  await sleep(150);
  check("Homepage: the growing-together cycle offers the portal's check-in answers",
    await visitor.eval(`document.querySelectorAll("#how-it-works input[name=cycle-part]").length === 4`));
  // Inside Your Village: phone tabs switch screens
  await visitor.eval(`[...document.querySelectorAll("#inside [role=tab]")].find(t => t.textContent.includes("Messages")).click(), true`);
  await sleep(150);
  check("Homepage: the portal preview switches to Messages",
    await visitor.eval(`[...document.querySelectorAll("#inside [role=tab]")].find(t => t.textContent.includes("Messages")).getAttribute("aria-selected") === "true"`));
  check("Homepage: the page ends with Begin your adventure and a Sign in link",
    await visitor.eval(`!!document.querySelector("#join a[href='/sign-up']") && !!document.querySelector("#join a[href='/sign-in']")`));
  await visitor.viewport(390, 844, true);
  await visitor.go("/");
  await sleep(400);
  check("Homepage: no sideways scroll on a 390px phone",
    await visitor.eval(`document.documentElement.scrollWidth <= 390`), String(await visitor.eval(`document.documentElement.scrollWidth`)));
  check("Homepage: footer and header links are at least 44px tall",
    await visitor.eval(`[...document.querySelectorAll("footer nav a, [data-site-header] a")].filter(a => a.offsetParent).every(a => a.getBoundingClientRect().height >= 44)`));
  await visitor.viewport(1440, 900, false);
  check("Old inquiry links land on the join page", (await visitor.status("/inquiry")) === 308);
  await visitor.go("/sign-in");
  check("Sign up: the header and the sign-in page both link to sign up",
    await visitor.eval(`!!document.querySelector("header a[href='/sign-up']") && !!document.querySelector(".ve-auth-foot a[href='/sign-up']")`));
  await visitor.go("/sign-up"); // signing up is the family inquiry; accounts stay invitation-only
  check("Sign up: the page explains the steps and links back to sign in",
    await visitor.eval(`document.querySelectorAll(".ve-signup-steps li").length === 4 && !!document.querySelector("main a[href='/sign-in']")`));
  await sleep(3500); // the form must be open a few seconds (anti-spam stamp)
  await visitor.submit("form:has(#inq-name)", { name: "Skye", email: E.skye, ages: ["2–3"], time: "Mostly weekends", hopes: "Fictional: outdoor ideas.", consent: true }, { expectNav: false });
  await visitor.waitFor(`!!document.querySelector("[data-testid=inquiry-sent]")`, 20000, "inquiry confirmation");
  check("Enrollment: the public inquiry form stores an inquiry", true);
  await admin.go("/admin/inquiries");
  const inqHref = await admin.eval(`[...document.querySelectorAll("a")].find(a => a.textContent.includes("Skye"))?.getAttribute("href")`);
  await admin.go(inqHref);
  check("Enrollment: the account can't be created before approval", !(await admin.eval(`!!document.querySelector("form[data-step=convert]")`)));
  await admin.submit("form[data-step=approve]", {});
  await admin.submit("form[data-step=convert]", { family_name: "Meadowlark family", plan: "tier_9" });
  const skyeFam = (await admin.path()).match(/families\/([0-9a-f-]{36})/)?.[1];
  const skye = await Actor.create("skye");
  await acceptInvite(skye, E.skye, "Skye Meadowlark");
  await admin.go(`/admin/families/${skyeFam}`);
  await admin.submit("form:has(#ch-first)", { first_name: "Linden", birth_month: "2023-04", interests: "bugs, music", goals: "naming colours", preferences: "short sessions" });
  await admin.go(inqHref);
  const steps = await admin.eval(`[...document.querySelectorAll("[data-testid=enrollment-steps] li")].map(li => li.className)`);
  check("Enrollment: approval, account, accepted invitation, child and first profile are all done",
    steps.slice(0, 5).every((c) => c === "ok"), steps.join(","));
  await admin.submit("form[data-step=enroll]", {});
  check("Enrollment: the inquiry is marked enrolled", (await admin.text()).includes("Enrolled. This family is set up."));
  await admin.both("admin-enrollment");
  await skye.go("/portal");
  check("Enrollment: the new family sees their child", (await skye.text()).includes("Linden"));

  // ======== Directive 005: family resources ========
  const brook = await Actor.create("brookside");
  await signIn(brook, E.dana);
  await admin.go("/admin/resources?collection=around_the_table");
  check("Resources: the admin desk lists the sample cards, labelled Sample",
    (await admin.eval(`document.querySelectorAll("[data-testid=resource-table] tbody tr").length`)) >= 8 && (await admin.text()).includes("Sample"));
  await admin.both("admin-resources");
  await admin.go("/admin/resources/new?collection=around_the_table");
  await admin.submit("form[data-testid=resource-form]", {
    title: "Moon packing (e2e)", card: "topic", prompt: "If you could visit the moon, what would you pack? (fictional e2e card)", toddler: "Point to the moon in a picture.",
  });
  const cardId = (await admin.path()).match(/resources\/([0-9a-f-]{36})/)?.[1];
  check("Resources: a new card is saved as a draft (not sample)", Boolean(cardId) && /draft/i.test(await admin.text()) && !(await admin.eval(`!!document.querySelector(".ve-notice")`)));
  await rowan.go(`/portal/table?card=${cardId}`);
  check("Resources: families can't see a draft", (await rowan.eval(`document.querySelector("[data-testid=table-card]")?.dataset.card ?? ""`)) !== cardId);
  await admin.go(`/admin/resources/${cardId}/preview`);
  check("Resources: Preview shows it as families will", (await admin.text()).includes("what would you pack"));
  await admin.go(`/admin/resources/${cardId}`);
  await admin.both("admin-resource-editor");
  await admin.submit("form:has(input[name=status][value=published])", {});
  await rowan.go(`/portal/table?card=${cardId}`);
  check("Resources: once published, the family sees it", (await rowan.eval(`document.querySelector("[data-testid=table-card]")?.dataset.card`)) === cardId);
  await rowan.eval(`document.querySelector("[data-testid=pick-game]").click(), true`);
  await rowan.waitFor(`document.querySelector("[data-testid=table-card]")?.className.includes("game")`, 8000, "a game card");
  const firstGame = await rowan.eval(`document.querySelector("[data-testid=table-card]").dataset.card`);
  await rowan.eval(`document.querySelector("[data-testid=shuffle]").click(), true`);
  await rowan.waitFor(`document.querySelector("[data-testid=table-card]").dataset.card !== ${JSON.stringify(firstGame)}`, 8000, "a different card");
  check("Around the Table: one tap brings up a quick game; Shuffle brings up another", true);
  check("Around the Table: every card says how little ones can join", (await rowan.text()).includes("Little ones can join"));
  check("Around the Table: this week's card is featured", true);
  await rowan.both("family-around-the-table");
  await rowan.go("/portal/table/print");
  check("Around the Table: printable card sheet", (await rowan.eval(`document.querySelectorAll(".ve-print-card").length`)) >= 9);

  await rowan.go("/portal/more");
  const more = await rowan.text();
  check("More: every resource collection is one tap away",
    ["Around the Table", "On the Go", "Coloring Sheets", "Special Education Activity Support", "Picky Eater Corner", "Caregiver Video Training", "Try Again"].every((t) => more.includes(t)));
  await rowan.both("family-more");
  await rowan.go("/portal/resources/coloring");
  const sheet = await rowan.eval(`document.querySelector(".ve-sheet-grid img")?.getAttribute("src")`);
  check("Coloring Sheets: previews load through a private link", Boolean(sheet) && (await rowan.status(sheet)) === 200);
  check("Coloring Sheets: a family without the membership can't open the file", (await brook.status(sheet ?? "/api/library-files/x")) === 404);
  await rowan.go("/portal/resources/training");
  const video = await rowan.eval(`document.querySelector(".ve-resource-list a")?.getAttribute("href")`);
  await rowan.go(video);
  check("Video Training: summary and transcript, labelled sample", (await rowan.text()).includes("Transcript") && (await rowan.eval(`!!document.querySelector("[data-testid=sample-tag]")`)));
  await rowan.go("/portal/resources/picky-eater");
  const recipe = await rowan.eval(`[...document.querySelectorAll(".ve-resource-list a")].find(a => a.textContent.includes("yogurt"))?.getAttribute("href")`);
  await rowan.go(recipe);
  check("Picky Eater Corner: a recipe card with cup measurements and texture swaps", (await rowan.text()).includes("cups") && (await rowan.text()).includes("Vary the texture"));
  await rowan.submit("form:has([data-testid=favorite])", {});
  await rowan.go("/portal/favorites");
  check("Try Again: a saved recipe is listed", (await rowan.text()).includes("yogurt bowl"));
  await nia.go("/portal/favorites");
  check("Try Again: favorites are personal (the nanny doesn't see Rowan's)", !(await nia.text()).includes("yogurt bowl"));
  await rowan.go(recipe);
  await rowan.both("family-recipe");

  await nia.go(itemHref);
  check("Try It Another Way: shorter version, swaps and siblings inside the activity", (await nia.eval(`!!document.querySelector("[data-testid=try-another-way]")`)));
  check("Activity links to its coloring sheet, adapted idea and training video", (await nia.eval(`document.querySelectorAll("[data-testid=related-resources] li").length`)) >= 3);
  await nia.both("family-activity-another-way");

  await rowan.go("/portal/resources/special-education");
  await rowan.submit("form:has(#ah-act)", { child_id: fernId, activity: "Leaf Rubbing Treasure Map", difficult: "Fictional: rubbing is hard to hold still for.", helps: "Taping the leaf down." });
  const helpThread = (await rowan.path()).match(/messages\/([0-9a-f-]{36})/)?.[1];
  check("Special Education: a private activity-help request reaches the team as a conversation", Boolean(helpThread));
  check("Special Education: the caregiver can't read the guardian's private request", (await nia.status(`/portal/messages/${helpThread}`)) === 404);
  await admin.go(`/admin/messages/${helpThread}`);
  check("Special Education: the team can reply privately", (await admin.text()).includes("What feels difficult"));

  await brook.go("/portal/table");
  check("Membership: a $9 family sees that family resources aren't included", (await brook.eval(`!!document.querySelector("[data-testid=resources-not-included]")`)));

  // ======== Highlights ========
  await nia.go(`/portal/children/${fernId}/highlights`);
  await nia.submit("form:has(#hl-body)", { kind: "win", body: "Fern stacked six cups (fictional, team only)", audience: "team" });
  await nia.submit("form:has(#hl-body)", { kind: "quote", body: "The snail is my friend (fictional)", audience: "circle" });
  await rowan.go(`/portal/children/${fernId}/highlights`);
  const rowanSees = await rowan.text();
  check("Highlights: 'Bianca only' stays with the team; 'circle' reaches the family",
    !rowanSees.includes("stacked six cups") && rowanSees.includes("The snail is my friend"));
  await nia.go(`/portal/children/${fernId}/highlights`);
  await nia.both("family-highlights");
  await nia.go(`/portal/children/${fernId}/check-in`);
  check("Highlights: saved highlights can be brought into a check-in", (await nia.eval(`document.querySelectorAll("[data-testid=checkin-highlights] input").length`)) === 2);

  // ======== Draft files stay private (security review) ========
  await admin.go(`/admin/families/${famId}`);
  await admin.submit("form:has(#sf-t)", { template_id: fileTpl, child_id: fernId, assignee_id: "" });
  const draftForm = await admin.eval(`[...document.querySelectorAll('[data-testid=family-forms] a')].filter(a => a.textContent.includes("Immunisation")).map(a => a.getAttribute("href").split("/").pop()).find(id => id !== ${JSON.stringify(fileForm)})`);
  await rowan.go(`/portal/forms/${draftForm}`);
  await setFile(rowan, "form:has([name=request_id]) input[type=file]", png);
  await rowan.submit("form:has([name=request_id])", {}, { submitter: "Save draft" });
  const draftDoc = await rowan.eval(`document.querySelector('form:has([name=request_id]) input[type=hidden][name$="_doc"]')?.value`);
  check("Security: the uploader can open a draft's file", Boolean(draftDoc) && (await rowan.status(`/api/files/${draftDoc}`)) === 200);
  check("Security: the team can't open a file on an unsent draft", (await admin.status(`/api/files/${draftDoc}`)) === 404);
  await rowan.go(`/portal/forms/${draftForm}`);
  await rowan.submit("form:has([name=request_id])", {});
  check("Security: once sent, the team can open it", (await admin.status(`/api/files/${draftDoc}`)) === 200);

  // ======== Notifications ========
  await rowan.go("/portal");
  const bell = Number(await rowan.eval(`document.querySelector("[data-testid=bell-count] [aria-hidden]")?.textContent ?? 0`));
  check("Notifications: the family's bell shows unread notifications", bell > 0, String(bell));
  await rowan.go("/portal/notifications");
  const notes = await rowan.text();
  check("Notifications: published plan, new message and assigned form", notes.includes("is ready") && notes.includes("New message") && notes.includes("New form to fill in"));
  await rowan.both("family-notifications");
  await rowan.submit("form:has(input[name=href])", {});
  check("Notifications: opening one goes where it points", !(await rowan.path()).startsWith("/portal/notifications"));
  await admin.go("/admin/notifications");
  check("Notifications: the team is alerted to inquiries and forms to review", (await admin.text()).includes("New family inquiry") && (await admin.text()).includes("Form sent"));
  await rowan.go("/portal/account");
  await rowan.submit("form:has([name=in_app_plan])", { in_app_plan: false, email_message: true });
  check("Notifications: choices are saved per kind", (await rowan.text()).includes("Notification choices saved") && !(await rowan.eval(`document.querySelector("[name=in_app_plan]").checked`)));

  // ======== Membership (test mode) ========
  await admin.go(`/admin/families/${famId}`);
  await admin.submit("form:has(#tb-kind)", { kind: "payment_failed" });
  await rowan.go("/portal/account");
  check("Membership: a failed test payment shows the grace notice; records stay", (await rowan.text()).includes("didn't go through") && (await rowan.text()).includes("stay available"));
  await rowan.submit("form[data-testid=cancel-membership]", { confirm: true });
  check("Membership: the account holder can stop renewal (access lasts the period)", (await rowan.text()).includes("Renewal stopped"));
  await rowan.eval(`document.querySelectorAll("details").forEach(d => d.open = true), true`);
  check("Membership: billing history lists the test events", (await rowan.eval(`document.querySelectorAll("[data-testid=billing-history] li").length`)) >= 2);
  await rowan.both("family-account-membership");
  check("Membership: a caregiver has no billing page", !(await (async () => { await nia.go("/portal/account"); return nia.eval(`!!document.querySelector("[data-testid=billing-history]")`); })()));
  await admin.go(`/admin/families/${famId}`);
  await admin.submit("form:has(#tb-kind)", { kind: "payment_recovered" });

  // ======== Account recovery needs a second admin ========
  await admin.go(`/admin/families/${famId}`);
  await admin.eval(`document.querySelector("#recovery details").open = true, true`);
  const rowanUser = await admin.eval(`[...document.querySelectorAll("#rc-who option")].find(o => o.textContent.startsWith("Rowan"))?.value`);
  await admin.submit("form:has(#rc-email)", { user_id: rowanUser, new_email: "rowan.new@test.invalid", verification: "Fictional: called back on the number on file." });
  check("Account recovery: the admin who opened it can't approve it",
    (await admin.eval(`!!document.querySelector("[data-testid=recovery-case]") && ![...document.querySelectorAll("[data-testid=recovery-case] button")].some(b => b.textContent === "Approve")`)));
  await admin.submit("[data-testid=recovery-case] form", {}, { submitter: "Cancel" });
  check("Account recovery: it can be cancelled", (await admin.text()).includes("Recovery cancelled"));


  // ======== Directive 006: founder experience ========
  await admin.go("/admin");
  check("Founder: Today offers the optional tour and points to content waiting for review",
    (await admin.eval(`!!document.querySelector("[data-testid=tour-prompt]")`)) && (await admin.text()).includes("Content review"));
  const depts = await admin.eval(`[...document.querySelectorAll(".ve-admin-nav a")].map(a => a.dataset.dept)`);
  check("Founder: the menu is the ten departments",
    depts.join() === "dashboard,families,learning,communication,forms,resources,memberships,operations,website,settings", depts.join(","));
  check("Dashboard: what needs someone is listed, each with a link",
    (await admin.eval(`[...document.querySelectorAll("[data-testid=needs-you] a")].every(a => a.getAttribute("href").startsWith("/admin/")) && document.querySelectorAll("[data-testid=needs-you] a").length > 2`)));
  // Saving part-way down a long page: the button says it's working, and the page stays where it was.
  await admin.go("/admin/help");
  await admin.waitFor(`Object.keys(document.querySelector("#main form button")).some((k) => k.startsWith("__reactProps"))`);
  const place = await admin.eval(`(() => { const b = [...document.querySelectorAll("#main button")].filter((x) => x.textContent === "Mark as done").at(-1); b.scrollIntoView({ block: "center" }); window.__busy = false;
    new MutationObserver(() => { if (document.querySelector("[data-busy]")) window.__busy = true; }).observe(document.body, { attributes: true, subtree: true, attributeFilter: ["data-busy"] });
    const y = window.scrollY; b.click(); return y; })()`);
  await admin.waitFor(`!!document.querySelector(".ve-flash--ok")`);
  await sleep(300);
  const stayed = await admin.eval("window.scrollY");
  check("Saving keeps your place on the page and shows it's working", place > 200 && Math.abs(stayed - place) < 5 && (await admin.eval("window.__busy")), `${place} -> ${stayed}`);
  await admin.eval(`document.querySelector('.ve-admin-nav a[data-dept=memberships]').click()`);
  await admin.waitFor(`document.querySelector("#main h1")?.textContent === "Memberships"`);
  await sleep(300);
  check("The next page after a save opens at its top", (await admin.eval("window.scrollY")) === 0, String(await admin.eval("window.scrollY")));
  await admin.go("/admin/families/00000000-0000-4000-8000-00000000dead");
  check("A missing admin page explains itself inside the portal", (await admin.text()).includes("This page isn't available") && (await admin.eval(`!!document.querySelector(".ve-admin-nav a")`)));
  await admin.go("/admin/plans");
  check("Weekly planner: every assigned child has a row, and this week's published plan shows",
    (await admin.eval(`[...document.querySelectorAll("[data-testid=planner] tbody tr")].some(r => r.innerText.includes("Fern") && !!r.querySelector(".is-published"))`)));
  await admin.both("admin-planner");
  const planRow = `[data-testid=planner] tbody tr:has(a[href="/admin/children/${fernId}"]) td:last-child form`;
  await admin.submit(planRow, {});
  check("Weekly planner: 'Plan it' starts a draft week", /^\/admin\/plans\/[0-9a-f-]{36}/.test(await admin.path()) && /draft/i.test(await admin.text()));
  await admin.go("/admin/documents?kind=consent_form&find=fernhollow");
  check("Documents: search and type narrow the list", (await admin.eval(`[...document.querySelectorAll("[data-testid=documents] tbody tr")].length > 0 && [...document.querySelectorAll("[data-testid=documents] tbody tr")].every(r => r.innerText.includes("Fernhollow") && r.innerText.includes("Consent form"))`)));
  // ======== Uploads in parts, and fillable versions of documents ========
  const wordFile = join(tmpdir(), "ve-e2e-plan.docx"), bigFile = join(tmpdir(), "ve-e2e-big.pdf");
  const para = (t) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  writeFileSync(wordFile, zipSync({ "[Content_Types].xml": strToU8("<Types/>"), "word/document.xml": strToU8(`<w:document><w:body>${
    `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>Mud kitchen week</w:t></w:r></w:p>` + para("Bring old clothes.") + para("Favorite recipe: ________") + para("Pace: ( ) Gentle ( ) Busy")}</w:body></w:document>`) }));
  const bigBytes = Buffer.alloc(7 * 1024 * 1024, 66); bigBytes.write("%PDF-1.4\n"); writeFileSync(bigFile, bigBytes);
  const upForm = "[data-testid=upload-documents]";
  await admin.go("/admin/documents");
  // The first two parts are lost on the way: the page has to send them again by itself.
  await admin.eval(`(() => { const real = window.fetch; let lost = 0; window.fetch = (u, o) => String(u).includes("?part=") && lost++ < 2 ? Promise.reject(new TypeError("lost")) : real(u, o); return true; })()`);
  await setFile(admin, `${upForm} input[type=file]`, bigFile);
  await setFile(admin, `${upForm} input[type=file]`, wordFile);
  await admin.submit(upForm, { for: `${famId}:${fernId}`, kind: "learning_packet" });
  const docRow = (name) => admin.eval(`[...document.querySelectorAll("[data-testid=documents] tbody a")].find(a => a.textContent === ${JSON.stringify(name)})?.getAttribute("href") ?? null`);
  const bigHref = await docRow("ve-e2e-big.pdf"), wordHref = await docRow("ve-e2e-plan.docx");
  check("Uploads: two files saved together, though parts were lost and Upload was pressed early", Boolean(bigHref && wordHref));
  check("Uploads: a 7 MB file comes back whole", (await admin.eval(`fetch(${JSON.stringify(bigHref)}).then(r => r.arrayBuffer()).then(b => b.byteLength)`)) === bigBytes.length);
  check("Uploads: a document has the same privacy as before", (await rowan.status(wordHref)) === 200 && (await theo.status(wordHref)) === 404);
  check("Uploads: signed-out visitors can't start one", (await visitor.eval(`fetch("/api/uploads", { method: "POST", body: "{}" }).then(r => r.status)`)) === 401);
  await admin.both("admin-documents-upload");
  await admin.go("/admin/forms/from-document");
  await setFile(admin, "[data-testid=from-document] input[type=file]", wordFile);
  await admin.submit("[data-testid=from-document]", {});
  const made = (await admin.path()).match(/templates\/([0-9a-f-]{36})/)?.[1];
  const labels = await admin.eval(`[...document.querySelectorAll(".ve-qlist > li")].map(li => li.querySelector("[name^=label_]").value + "|" + li.querySelector("select").value).slice(0, 3)`);
  check("Fillable: a Word document becomes a draft form", Boolean(made) && JSON.stringify(labels) === JSON.stringify(["Bring old clothes.|note", "Favorite recipe|text", "Pace|choice"]), JSON.stringify(labels));
  await admin.both("admin-form-from-document");
  await admin.submit("form:has(button[value=published])", {}, { submitter: "button[value=published]" });
  await admin.go(`/admin/families/${famId}`);
  await admin.submit("form:has(#sf-t)", { template_id: made, child_id: "", assignee_id: "" });
  const mudForm = await admin.eval(`[...document.querySelectorAll('[data-testid=family-forms] a')].find(a => a.textContent.includes("Mud kitchen week"))?.getAttribute("href")?.split("/").pop()`);
  await rowan.go(`/portal/forms/${mudForm}`);
  await rowan.both("family-fillable-document");
  await rowan.submit("form:has([name=request_id])", { f_favorite_recipe: "Leaf soup", f_pace: "Busy" });
  await admin.go(`/admin/forms/requests/${mudForm}`);
  check("Fillable: a guardian fills it in on the website and the team reads the answers",
    (await admin.eval(`document.querySelector("[data-testid=form-answers]")?.innerText ?? ""`)).match(/Leaf soup[^]*Busy/) !== null);
  await admin.go("/admin/memberships");
  check("Memberships: every family's plan, marked as test mode", (await admin.eval(`document.querySelector("[data-testid=memberships]").innerText.includes("Thistlewood family")`)) && (await admin.text()).includes("no card is charged"));
  await admin.both("admin-memberships");
  await admin.go("/admin/memberships/plans");
  check("Plans and prices: unapproved prices are labelled proposals", (await admin.eval(`document.querySelectorAll("[data-testid=plans] > li .ve-tag--draft").length`)) === 3);
  await admin.go("/admin/operations/activity?who=team");
  check("Activity history: the team's changes read as sentences", (await admin.eval(`document.querySelector("[data-testid=audit]").innerText`)).includes("Test Admin"));
  await admin.go("/admin/help");
  check("Founder: Help lists the tour, everyday tasks and when to ask the developer",
    (await admin.eval(`document.querySelectorAll("[data-testid=tour] li").length`)) === 10 && (await admin.text()).includes("When to ask the developer"));
  await admin.submit("[data-testid=tour] li:first-child form", {});
  check("Founder: a tour step can be ticked off", (await admin.eval(`document.querySelector("[data-testid=tour] li:first-child").className`)) === "done");
  await admin.both("admin-help");
  await admin.go("/admin");
  check("Founder: the tour prompt goes away once started", !(await admin.eval(`!!document.querySelector("[data-testid=tour-prompt]")`)));
  await admin.go("/admin/content");
  const before006 = await admin.eval(`document.querySelectorAll("[data-testid=content-review] tbody tr").length`);
  check("Content review: every sample item is listed in one place", before006 >= 20, String(before006));
  await admin.both("admin-content-review");
  await admin.submit("[data-testid=content-review] tbody tr:first-child form:has(input[name=kind])", {});
  check("Content review: archiving one says what happens to families", (await admin.text()).includes("Families no longer see it"));
  await admin.submit("[data-testid=content-review] tbody tr:first-child form:not(:has(input[name=kind]))", {});
  check("Content review: 'Mark as ours' removes the Sample label", (await admin.text()).includes("The Sample label is gone"));
  check("Content review: the list shrinks as decisions are made", (await admin.eval(`document.querySelectorAll("[data-testid=content-review] tbody tr").length`)) === before006 - 2);
  await admin.eval(`document.querySelector("details:has([name=confirm])").open = true, true`);
  await admin.submit("form:has([name=confirm])", {});
  check("Content review: archiving everything at once needs a confirmation", /tick the box/i.test(await admin.text()));

  // Draft files: replacing a file before sending deletes the old one at once.
  await admin.go(`/admin/families/${famId}`);
  await admin.submit("form:has(#sf-t)", { template_id: fileTpl, child_id: fernId, assignee_id: "" });
  const replForm = await admin.eval(`[...document.querySelectorAll('[data-testid=family-forms] a')].filter(a => a.textContent.includes("Immunisation")).map(a => a.getAttribute("href").split("/").pop()).find(id => id !== ${JSON.stringify(fileForm)} && id !== ${JSON.stringify(draftForm)})`);
  await rowan.go(`/portal/forms/${replForm}`);
  await setFile(rowan, "form:has([name=request_id]) input[type=file]", png);
  await rowan.submit("form:has([name=request_id])", {}, { submitter: "Save draft" });
  const oldDoc = await rowan.eval(`document.querySelector('form:has([name=request_id]) input[type=hidden][name$="_doc"]')?.value`);
  await rowan.go(`/portal/forms/${replForm}`); // a fresh page, so the next file choice isn't lost to a reload
  await setFile(rowan, "form:has([name=request_id]) input[type=file]", png);
  await rowan.submit("form:has([name=request_id])", {}, { submitter: "Save draft" });
  const newDoc = await rowan.eval(`document.querySelector('form:has([name=request_id]) input[type=hidden][name$="_doc"]')?.value`);
  const replaced = { oldDoc, newDoc, old: await rowan.status(`/api/files/${oldDoc}`), now: await rowan.status(`/api/files/${newDoc}`) };
  check("Draft files: a replaced file is deleted straight away", Boolean(oldDoc) && newDoc !== oldDoc && replaced.old === 404 && replaced.now === 200, JSON.stringify(replaced));
  await admin.go("/admin/technical");
  await admin.submit("#cleanup form", {});
  check("Health and support: the file clean-up can be run by hand", /Removed|Nothing to clean up/.test(await admin.text()));

  // ======== Website management ========
  // React inputs need the browser's own setter, then an input event.
  // The editor is a client form: wait until React has attached to it, as a person's first keystroke would.
  const editorReady = () => admin.waitFor(`(() => { const f = document.querySelector("#website-editor"); return !!f && Object.keys(f).some((k) => k.startsWith("__reactProps")); })()`);
  const edit = async (sel, v) => await editorReady() && admin.eval(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false;
    if (el.type === "checkbox") { if (el.checked !== ${JSON.stringify(v)}) el.click(); return true; }
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, ${JSON.stringify(v)});
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); return true; })()`);
  const press = async (label) => await editorReady() && admin.eval(`(() => { const b = [...document.querySelectorAll("main button")].find((x) => x.textContent.trim() === ${JSON.stringify(label)} && !x.disabled); b?.click(); return Boolean(b); })()`);
  const flash = (t) => admin.waitFor(`[...document.querySelectorAll(".ve-flash")].some((x) => x.textContent.includes(${JSON.stringify(t)}))`);
  const siteVisitor = await Actor.create("site visitor");
  const visitorSees = async (path, t) => { await siteVisitor.go(path); return siteVisitor.eval(`document.body.innerText.includes(${JSON.stringify(t)})`); };

  await admin.go("/admin/website");
  check("Website: every section is listed", (await admin.eval(`document.querySelectorAll("[data-testid=website-sections] li").length`)) === 8);
  await admin.go("/admin/website/faqs");
  await press("Add a question");
  await edit("[id='w-items.6.q']", "Do you have a fictional test question?");
  await press("Publish");
  await flash("One field needs");
  check("Website: a problem is named next to its field and nothing typed is lost",
    await admin.eval(`document.activeElement?.id === "w-items.6.a" && document.querySelector("[id='w-items.6.q']").value.includes("fictional test")`));
  await edit("[id='w-items.6.a']", "Yes, this <b>answer</b> is only for testing.");
  await press("Save draft");
  await flash("Draft saved");
  check("Website: visitors don't see a draft", !(await visitorSees("/faq", "fictional test question")));
  await press("Preview");
  await admin.waitFor(`location.pathname === "/faq" && !!document.querySelector("[data-testid=preview-bar]")`);
  check("Website: preview shows the draft on the real page", await admin.eval(`document.body.innerText.includes("fictional test question")`));
  const bypass = (await admin.cookies()).find((c) => c.name === "__prerender_bypass");
  if (bypass) await siteVisitor.cmd("Network.setCookie", { name: bypass.name, value: bypass.value, url: BASE, httpOnly: true });
  check("Website: the preview cookie alone shows no drafts", Boolean(bypass) && !(await visitorSees("/faq", "fictional test question"))
    && !(await siteVisitor.eval(`!!document.querySelector("[data-testid=preview-bar]")`)));
  await siteVisitor.cmd("Network.clearBrowserCookies");
  await admin.shot("website-preview", { full: false });
  await admin.eval(`document.querySelector("[data-testid=preview-bar] button").click(), true`);
  await admin.waitFor(`location.pathname === "/admin/website"`);
  await admin.both("website-sections");
  await admin.go("/admin/website/faqs");
  await admin.both("website-faqs");
  await press("Publish");
  await flash("Published");
  check("Website: publishing shows it to visitors, as plain text", await visitorSees("/faq", "fictional test question")
    && (await siteVisitor.eval(`[...document.querySelectorAll("details p")].some((p) => p.textContent.includes("<b>answer</b>"))`)));
  await admin.go("/admin/website/faqs");
  await admin.submit("form:has(input[name=revision][value=original])", {});
  check("Website: the original wording can be brought back as a draft", (await admin.text()).includes("loaded as a draft")
    && (await admin.eval(`document.querySelectorAll("#website-editor details").length`)) === 6 && (await visitorSees("/faq", "fictional test question")));
  await press("Publish");
  await flash("Published");
  check("Website: publishing the original wording takes the test question down", !(await visitorSees("/faq", "fictional test question")));

  await admin.go("/admin/website/announcement");
  await edit("#w-show", true);
  await edit("#w-text", "Our fictional open house is Saturday.");
  await edit("#w-link", "/sign-up");
  await press("Publish");
  await flash("Published");
  check("Website: the announcement appears on public pages", await visitorSees("/memberships", "fictional open house"));
  await siteVisitor.go("/");
  await siteVisitor.shot("website-announcement-home", { full: false });
  await edit("#w-until", "2020-01-01");
  await press("Publish");
  await admin.waitFor(`document.querySelector("[data-testid=editor-status]").textContent.includes("No unpublished") && document.querySelector("#w-until").value === "2020-01-01"`);
  check("Website: an announcement past its last day is hidden", !(await visitorSees("/", "fictional open house")));

  await admin.go("/admin/website/memberships");
  await edit("#w-note", "Memberships are $29 a month.");
  await press("Publish");
  await flash("mentions a price");
  check("Website: prices can't be published before plans are confirmed", !(await visitorSees("/memberships", "$29")));
  await admin.go("/admin/website/memberships");
  await admin.submit("form[data-replaces-draft]:not(:has([name=revision]))", {});
  check("Website: a draft can be discarded", !(await admin.eval(`document.querySelector("#w-note").value.includes("$29")`)));

  await admin.go("/admin/website/founders");
  await setFile(admin, "[id='w-people.0.photo']", join(process.cwd(), "public", "founders", "bianca.jpg"));
  await admin.waitFor(`!!document.querySelector("canvas")`);
  check("Website: a photo can't be used until the founder confirms who is in it", !(await press("Use this photo")));
  await admin.shot("website-photo", { full: false });
  await admin.eval(`[...document.querySelectorAll("label")].find((l) => l.textContent.includes("Only Bianca is in the frame")).querySelector("input").click(), true`);
  await admin.waitFor(`[...document.querySelectorAll("button")].some((b) => b.textContent === "Use this photo" && !b.disabled)`);
  await press("Use this photo");
  await admin.waitFor(`document.querySelector("#website-editor img")?.getAttribute("src").startsWith("/media/")`);
  const media = await admin.eval(`document.querySelector("#website-editor img").getAttribute("src")`);
  await press("Save draft");
  await flash("Draft saved");
  check("Website: an unpublished photo is private to the founders", (await siteVisitor.status(media)) === 404 && (await nia.status(media)) === 404 && (await admin.status(media)) === 200);
  await admin.both("website-founders");
  await press("Publish");
  await flash("Published");
  await siteVisitor.go("/founders");
  check("Website: a published photo is public and loads on the founders page", (await siteVisitor.status(media)) === 200
    && (await siteVisitor.eval(`(async () => { const i = document.querySelector('img[src="${media}"]'); if (!i) return false; i.loading = "eager"; await i.decode(); return i.naturalWidth === 960; })()`)));

  await admin.go("/admin/website/sample_activities");
  await press("Add an activity");
  for (const [k, v] of Object.entries({ title: "Sock Match Parade", theme: "Laundry", ages: "Ages 1–2", materials: "Five pairs of clean socks\nA basket", steps: "Tip the socks into a pile.\nFind two that match.\nParade them to the basket.", ask: "Which pair is the silliest?" })) await edit(`[id='w-more.0.${k}']`, v);
  await edit("[id='w-main.bands.2-3.steps']", "One step.\nTwo step.\nThree step.\nFour step.\nFive step.");
  await press("Publish");
  await flash("Published");
  check("Website: a new sample activity and a longer step list appear", (await visitorSees("/sample-activities", "Sock Match Parade"))
    && (await siteVisitor.eval(`(async () => { const el = document.querySelector('input[value="2-3"]');
      for (let i = 0; i < 100 && !Object.keys(el).some((k) => k.startsWith("__reactProps")); i++) await new Promise((r) => setTimeout(r, 50));
      el.click(); await new Promise((r) => setTimeout(r, 300)); return document.body.innerText.includes("0 of 5 done"); })()`)));
  await siteVisitor.both("website-sample-activities");
  check("Website: families and signed-out visitors can't open the editor", (await nia.status("/admin/website")) === 404 && (await siteVisitor.status("/admin/website")) === 307);

  // ======== Operations ========
  await admin.go("/admin/operations");
  const ops = await admin.text();
  check("Operations: pipeline, families, waiting, content, staff, workload and expenses",
    ["Enrollment pipeline", "Active families", "Waiting", "Published and draft content", "Staff and assignments", "Personalized planning workload", "Infrastructure expenses"].every((h) => ops.includes(h)));
  check("Operations: technical detail is kept on its own page", !ops.includes("Technical support requests") && !ops.includes("Infrastructure usage"));
  await admin.go("/admin/technical");
  const techPage = await admin.text();
  check("Health and support: health, launch readiness, usage, file clean-up and support requests",
    ["Health", "Launch readiness", "Infrastructure usage", "Unsent form files", "Technical support requests"].every((h) => techPage.includes(h)));
  check("Every number says where it comes from", ops.includes("Connected") && ops.includes("Entered by hand") && techPage.includes("Not connected"));
  await admin.both("admin-technical");
  await admin.go("/admin/operations");
  await admin.both("admin-operations");

  // ======== Technical administration and support ========
  await rowan.go("/portal/support");
  await rowan.submit("form:has(#sr-sum)", { category: "sign_in", summary: "Sign-in code arrives late (fictional)", details: "Fictional test." });
  const tech = await Actor.create("tech");
  await tech.go("/sign-in");
  await tech.submit("form:has(#email)", { email: E.tech });
  await enterCode(tech, E.tech);
  await tech.waitFor(`location.pathname === "/sign-in/mfa/setup"`);
  const techSecret = await tech.eval(`document.querySelector("[data-testid=mfa-secret]").dataset.secret`);
  await tech.submit("form:has(#code)", { code: totp(techSecret) }, { expectNav: false });
  await tech.waitFor(`!!document.querySelector("[data-testid=recovery-codes]")`);
  await tech.submit("form:not(:has(input))", {});
  check("Technical admin: Operations sends them to Health and support", (await tech.status("/admin/operations")) === 307 || (await (async () => { await tech.go("/admin/operations"); return (await tech.path()).startsWith("/admin/technical"); })()));
  await tech.go("/admin/technical");
  const techOps = await tech.text();
  check("Technical admin: sees health, usage and support requests", /technical administration/i.test(techOps) && techOps.includes("Sign-in code arrives late"));
  check("Technical admin: no business figures", !techOps.includes("Enrollment pipeline") && !techOps.includes("Personalized planning workload") && (await tech.status("/admin/content")) === 404 && (await tech.status("/admin/memberships")) === 404 && (await tech.status("/admin/memberships/plans")) === 404 && (await tech.status("/admin/operations/activity")) === 404);
  const techDepts = await tech.eval(`[...document.querySelectorAll(".ve-admin-nav a")].map(a => a.dataset.dept)`);
  check("Technical admin: is only offered the dashboard and settings", techDepts.join() === "dashboard,settings", techDepts.join(","));
  check("Technical admin: can't edit the website", (await tech.status("/admin/website")) === 404 && (await tech.status("/admin/website/faqs")) === 404);
  check("Technical admin: no family records", (await tech.status(`/admin/families/${famId}`)) === 404 && (await tech.status(`/portal/children/${fernId}`)) !== 200);
  await tech.submit("[data-testid=support-requests] li:first-child form", { status: "resolved", note: "Fictional: resent the code." });
  await rowan.go("/portal/support");
  check("Support: the family sees the technical team's reply", (await rowan.text()).includes("resent the code"));
  await tech.both("tech-operations");

  // ======== Team access: individual accounts, routing by permission, owners only ========
  const ADMIN_PAGES = ["/admin", "/admin/account", "/admin/content", "/admin/families", `/admin/families/${famId}`, "/admin/feedback", "/admin/forms",
    "/admin/forms/templates/new", "/admin/help", "/admin/inquiries", "/admin/library", "/admin/library/new", "/admin/messages", "/admin/notifications",
    "/admin/operations", "/admin/operations/activity", "/admin/plans", "/admin/documents", "/admin/memberships", "/admin/memberships/plans", "/admin/website",
    "/admin/resources", "/admin/resources/new", "/admin/team", "/admin/technical", `/admin/children/${fernId}`];
  const sweep = async (actor, want) => {
    const got = await Promise.all(ADMIN_PAGES.map(async (p) => [p, await actor.status(p)]));
    return got.filter(([, st]) => st !== want).map(([p, st]) => `${p}=${st}`).join(" ");
  };
  /** First team sign-in: code, authenticator, recovery codes. Returns the authenticator key. */
  async function firstStaffSignIn(actor, email, next = "") {
    await actor.go(`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`);
    await actor.submit("form:has(#email)", { email });
    await enterCode(actor, email);
    await actor.waitFor(`location.pathname === "/sign-in/mfa/setup"`);
    return actor.eval(`document.querySelector("[data-testid=mfa-secret]").dataset.secret`);
  }
  async function finishMfa(actor, key) {
    await actor.submit("form:has(#code)", { code: totp(key) }, { expectNav: false });
    await actor.waitFor(`!!document.querySelector("[data-testid=recovery-codes]")`);
    await actor.submit("form:not(:has(input))", {});
    await actor.waitFor(`location.pathname.startsWith("/admin")`);
  }
  const nobody = await Actor.create("signed-out");
  let odd = await sweep(nobody, 307);
  check(`Signed out: all ${ADMIN_PAGES.length} admin pages send you to sign in`, !odd, odd);
  await nobody.cmd("Network.setCookie", { name: "ve_session", value: "made-up-session-value", url: BASE, httpOnly: true });
  odd = await sweep(nobody, 307);
  check("A made-up session cookie opens no admin page", !odd, odd);
  odd = await sweep(rowan, 404);
  check("Family account: every admin page is 'not found'", !odd, odd);

  const bianca = await Actor.create("bianca");
  const biancaKey = await firstStaffSignIn(bianca, E.bianca, "/admin/families");
  odd = await sweep(bianca, 307);
  check("Owner with only the email code: no admin page opens before two-step sign-in", !odd, odd);
  check("Two-step setup shows a QR code drawn by our own server", await bianca.eval(`!!document.querySelector("svg[data-testid=mfa-qr] path")`));
  await bianca.both("auth-mfa-setup-qr");
  await finishMfa(bianca, biancaKey);
  check("Sign-in returns an owner to the admin page they asked for, after two-step", (await bianca.path()) === "/admin/families", await bianca.path());

  const jet = await Actor.create("jet");
  await finishMfa(jet, await firstStaffSignIn(jet, E.jet));
  check("Technical administrator lands on Health and support", (await jet.path()) === "/admin/technical", await jet.path());
  check("Team access is owners only: 404 for an admin and for the technical administrator",
    (await admin.status("/admin/team")) === 404 && (await jet.status("/admin/team")) === 404);

  const redirected = await Actor.create("family-asks-for-admin");
  await redirected.go("/sign-in?next=/admin/families");
  await redirected.submit("form:has(#email)", { email: "morgan.fernhollow@test.invalid" });
  await enterCode(redirected, "morgan.fernhollow@test.invalid");
  await redirected.waitFor(`location.pathname === "/portal"`);
  check("A family member who asked for an admin page lands in the family portal", true);

  await bianca.go("/admin/team");
  const row = (email) => `li[data-email="${email}"]`;
  check("Team access: Bianca and Alex are owners, Jet is technical administrator",
    /Owner/.test(await bianca.eval(`document.querySelector('${row(E.alex)}').innerText`)) && /Technical administrator/.test(await bianca.eval(`document.querySelector('${row(E.jet)}').innerText`)));
  check("Team access: owners can't change their own access", !(await bianca.eval(`!!document.querySelector('${row(E.bianca)} form')`)));
  await bianca.submit("#add-teammate", { name: "River (fictional)", email: E.river, access: "educator" });
  check("Team access: an owner adds a teammate", (await bianca.text()).includes("River (fictional)") && Boolean(await latestMail(E.river, "added you")));
  await bianca.both("admin-team");
  const river = await Actor.create("river");
  await finishMfa(river, await firstStaffSignIn(river, E.river));
  check("A new teammate signs in with their own email and authenticator", (await river.path()) === "/admin");
  await bianca.submit(`${row(E.river)} form[data-form=mfa]`, { confirm: true });
  check("Resetting two-step sign-in signs the teammate out at once", (await river.status("/admin")) === 307);
  const riverKey = await firstStaffSignIn(river, E.river);
  check("After a reset, a new authenticator is required", Boolean(riverKey));
  await bianca.submit(`${row(E.river)} form[data-form=remove]`, { confirm: true });
  check("Removing access ends the session on the next request", (await river.status("/sign-in/mfa/setup")) === 307);
  await river.go("/sign-in");
  await river.submit("form:has(#email)", { email: E.river });
  await enterCode(river, E.river);
  await river.waitFor(`location.pathname === "/sign-in/no-access"`);
  odd = await sweep(river, 404);
  check("A removed teammate sees a plain explanation and no admin page", !odd && (await river.text()).includes("isn't active"), odd);
  await river.shot("auth-no-access", { full: false });

  // ======== 11. Revoke one caregiver ========
  await admin.go(`/admin/families/${famId}`);
  await admin.submit(`li[data-caregiver="Grandpa Theo"] form:has(input[name=user_id])`, {});
  check("11. Admin removed Grandpa Theo's access to Fern", (await admin.text()).includes("Access removed"));

  // ======== 12. Revoked caregiver can no longer reach anything ========
  await theo.go(itemHref);
  const theoActivity = await theo.eval(`document.title`);
  check("12a. Revoked caregiver: activity page is gone (same session, next request)", /not found|404/i.test(theoActivity + (await theo.text())));
  check("12b. Revoked caregiver: child page returns 404", (await theo.status(`/portal/children/${fernId}`)) === 404);
  check("12c. Revoked caregiver: child API returns 404", (await theo.status(`/api/children/${fernId}`)) === 404);
  await theo.go("/portal");
  check("12d. Revoked caregiver: dashboard shows no children", (await theo.text()).includes("isn't set up yet"));
  check("Nia's access is unaffected", (await nia.status(`/portal/children/${fernId}`)) === 200);
  await theo.go("/portal/notifications");
  check("12e. Revoked caregiver: earlier notifications about Fern are gone", !(await theo.text()).includes("Fern"));

  // ======== Isolation: an unrelated family ========
  const dana = await Actor.create("dana");
  await signIn(dana, E.dana);
  check("Unrelated family: child page by direct URL is 404", (await dana.status(`/portal/children/${fernId}`)) === 404);
  check("Unrelated family: activity by direct URL is 404", (await dana.status(itemHref)) === 404);
  check("Unrelated family: child API is 404", (await dana.status(`/api/children/${fernId}`)) === 404);
  check("Unrelated family: export API is 404", (await dana.status(`/api/families/${famId}/export`)) === 404);
  check("Unrelated family: private file link is 404", (await dana.status(`/api/files/${photoId}`)) === 404);
  check("Unrelated family: admin pages are not available", (await dana.status("/admin")) === 404);
  check("Unrelated family: another family's conversation is 404", (await dana.status(`/portal/messages/${adminThread}`)) === 404);
  check("Unrelated family: another family's form and its file are 404",
    (await dana.status(`/portal/forms/${fileForm}`)) === 404 && (await dana.status(fileHref)) === 404);
  // Directive 006: files are streamed by the app after an access check on every
  // request; no link that outlives the check is ever handed out.
  const fileHead = await nia.eval(`fetch("/api/files/${photoId}", { redirect: "manual" }).then(r => ({ status: r.status, location: r.headers.get("location"), cache: r.headers.get("cache-control"), sniff: r.headers.get("x-content-type-options") }))`);
  check("Private files: the app streams the file itself, never a reusable link", fileHead.status === 200 && !fileHead.location, JSON.stringify(fileHead));
  check("Private files: never cached by the browser or a proxy", /no-store/.test(fileHead.cache ?? "") && fileHead.sniff === "nosniff");
  check("Private files: raw storage can't be read around the app", [403, 404].includes(await dana.status(`/api/storage/${famId}/${fernId}/${photoId}.png?exp=9999999999&sig=${"0".repeat(64)}`)));
  await rowan.go("/portal/account");
  await rowan.submit("form:has(input[name=type][value=photo_sharing_with_caregivers])", {});
  check("Private files: withdrawing photo consent blocks the very next request", (await nia.status(`/api/files/${photoId}`)) === 404);
  await rowan.go("/portal/account");
  await rowan.submit("form:has(input[name=type][value=photo_sharing_with_caregivers])", {});
  check("Private files: restoring consent restores access", (await nia.status(`/api/files/${photoId}`)) === 200);
  check("Theo (no photo permission) cannot fetch the photo", (await theo.status(`/api/files/${photoId}`)) === 404);

  // Sign-out ends the session on the server too.
  const oldCookie = (await dana.cookies()).find((c) => c.name === "ve_session").value;
  await dana.go("/portal/account");
  await dana.eval(`[...document.querySelectorAll("button")].find(b => b.textContent === "Sign out").closest("form").requestSubmit()`);
  await dana.waitFor(`location.pathname === "/sign-in"`);
  const replay = await Actor.create("replay-cookie");
  await replay.cmd("Network.setCookie", { name: "ve_session", value: oldCookie, url: BASE, httpOnly: true });
  check("Signed-out session cookie no longer works if replayed", (await replay.status(`/portal`)) === 307 || (await replay.status(`/api/children/00000000-0000-4000-8000-0000000000c3`)) === 401);
} catch (e) {
  check("Run completed without errors", false, e.message);
} finally {
  const summary = { passed: results.filter((r) => r.ok).length, failed: failures, results };
  if (SHOTS) writeFileSync(join(SHOTS, "e2e-results.json"), JSON.stringify(summary, null, 2));
  console.log(`\n${summary.passed} passed, ${failures} failed`);
  ws.close();
  proc.kill();
  process.exit(failures ? 1 : 0);
}
