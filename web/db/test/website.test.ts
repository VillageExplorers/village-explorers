/*
  Website management: who may edit, drafts that can't leak or overwrite each
  other, publishing and history, the price guard, public photos, and the
  content rules shared by the editor and the server.
  Run: npm run test:db
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openTestDb, type TestDb } from "./harness.ts";
import { withUser, type Queryable } from "../../lib/db/withUser.ts";
import { announcementOn, defaultContent, ohioToday, resolveContent, SECTION_KEYS, validate } from "../../lib/site/sections.ts";
import { cleanJpeg } from "../../lib/site/jpeg.ts";

const id = (s: string) => `00000000-0000-4000-8000-0000000000${s}`;
const U = { admin: id("a1"), educator: id("a2"), tech: id("a3"), parent: id("b1") };

let db: TestDb;
before(async () => { db = await openTestDb(); });
after(() => db.close());

/** Runs as one person and rolls everything back. */
async function as(user: string, fn: (q: Queryable) => Promise<void>, aal: "aal1" | "aal2" = "aal2") {
  await withUser(db, user, async (q) => { await fn(q); await (q as Queryable & { rollback(): Promise<void> }).rollback(); }, { aal })
    .catch((e) => { if (!/rollback/i.test(String(e?.message))) throw e; });
}
async function refuses(q: Queryable, sql: string, params: unknown[], re: RegExp) {
  await q.query("savepoint r");
  try { await q.query(sql, params); } catch (e) {
    await q.query("rollback to savepoint r");
    assert.match(String((e as Error).message), re);
    return;
  }
  assert.fail(`expected ${re} from: ${sql}`);
}
async function asServer<T>(q: Queryable, sql: string, params: unknown[] = []) {
  await q.query("reset role");
  try { return (await q.query<T>(sql, params)).rows; } finally { await q.query("set local role authenticated"); }
}
const save = async (q: Queryable, key: string, content: unknown, rev: number) =>
  (await q.query<{ r: number }>("select save_site_draft($1, $2::jsonb, $3) r", [key, JSON.stringify(content), rev])).rows[0].r;
const live = (q: Queryable) => asServer<{ key: string; content: Record<string, unknown> }>(q, "select * from published_site_content()");

test("only owners and admins with MFA can read or change website content", async () => {
  const args = ["faqs", "{}", 0];
  for (const u of [U.educator, U.tech, U.parent]) {
    await as(u, async (q) => {
      await refuses(q, "select save_site_draft($1, $2::jsonb, $3)", args, /only an owner or admin/);
      await refuses(q, "select publish_site_section('faqs', 0)", [], /only an owner or admin/);
      await refuses(q, "insert into site_images (id, storage_path) values ($1, $2)", [randomUUID(), `site/${randomUUID()}.jpg`], /row-level security/);
    });
  }
  await as(U.admin, (q) => refuses(q, "select save_site_draft($1, $2::jsonb, $3)", args, /only an owner or admin/), "aal1");
  await as(U.admin, async (q) => {
    await save(q, "faqs", { items: [] }, 0);
    await q.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: U.educator, role: "authenticated", aal: "aal2" })]);
    assert.equal((await q.query("select 1 from site_sections")).rows.length, 0);
  });
});

test("tables can't be written around the functions, and server functions aren't callable by people", async () => {
  await as(U.admin, async (q) => {
    await save(q, "home", { lede: "x" }, 0);
    await refuses(q, "update site_sections set published = '{}'::jsonb", [], /permission denied/);
    await refuses(q, "delete from site_revisions", [], /permission denied/);
    await refuses(q, "select * from published_site_content()", [], /permission denied/);
    await refuses(q, "select published_site_image($1)", [randomUUID()], /permission denied/);
    await refuses(q, "select lock_site_section('home', 1)", [], /permission denied/);
    await refuses(q, "select save_site_draft('logo', '{}'::jsonb, 0)", [], /check constraint/);
  });
});

test("a draft stays private until it's published, and every published version is kept", async () => {
  await as(U.admin, async (q) => {
    let rev = await save(q, "home", { lede: "first" }, 0);
    assert.equal((await live(q)).length, 0);
    await q.query("select publish_site_section('home', $1)", [rev]);
    assert.equal((await live(q))[0].content.lede, "first");
    rev = await save(q, "home", { lede: "second" }, rev + 1);
    assert.equal((await live(q))[0].content.lede, "first");
    await q.query("select publish_site_section('home', $1)", [rev]);
    const old = (await q.query<{ version: number; content: { lede: string } }>("select version, content from site_revisions where section = 'home' order by version")).rows;
    assert.deepEqual(old.map((o) => [o.version, o.content.lede]), [[1, "first"], [2, "second"]]);
    await refuses(q, "select publish_site_section('home', $1)", [rev + 1], /no draft/);
    const log = await asServer<{ action: string }>(q, "select action from audit_log where entity = 'site_sections' and entity_id = 'home' order by id");
    assert.deepEqual(log.map((l) => l.action).sort(), ["draft", "draft", "publish", "publish"]);
  });
});

test("an older editor can't overwrite, publish or discard newer work", async () => {
  await as(U.admin, async (q) => {
    const rev = await save(q, "faqs", { items: [1] }, 0);
    await refuses(q, "select save_site_draft('faqs', '{}'::jsonb, 0)", [], /someone else changed/);
    await refuses(q, "select publish_site_section('faqs', 0)", [], /someone else changed/);
    await refuses(q, "select discard_site_draft('faqs', 0)", [], /someone else changed/);
    await q.query("select discard_site_draft('faqs', $1)", [rev]);
    assert.equal((await q.query<{ draft: unknown }>("select draft from site_sections where key = 'faqs'")).rows[0].draft, null);
  });
});

test("prices can't be published until the plans are confirmed", async () => {
  await as(U.admin, async (q) => {
    let rev = 0;
    for (const note of ["Only $29 a month", "From 9 dollars"]) {
      rev = await save(q, "memberships", { note }, rev);
      await refuses(q, "select publish_site_section('memberships', $1)", [rev], /mentions a price/);
    }
    await asServer(q, "update membership_plans set confirmed = true");
    await q.query("select publish_site_section('memberships', $1)", [rev]);
  });
});

test("a photo is public only while a published section uses it", async () => {
  await as(U.admin, async (q) => {
    const img = randomUUID();
    const path = `site/${img}.jpg`;
    const visible = async () => (await asServer<{ p: string | null }>(q, "select published_site_image($1) p", [img]))[0].p;
    await q.query("insert into site_images (id, storage_path) values ($1, $2)", [img, path]);
    const rev = await save(q, "founders", { people: [{ photo: `image:${img}` }] }, 0);
    assert.equal(await visible(), null);
    await q.query("select publish_site_section('founders', $1)", [rev]);
    assert.equal(await visible(), path);
    const r2 = await save(q, "founders", { people: [] }, rev + 1);
    await q.query("select publish_site_section('founders', $1)", [r2]);
    assert.equal(await visible(), null);
  });
});

test("the built-in wording passes its own rules and is what an empty database shows", () => {
  const site = resolveContent([]);
  for (const k of SECTION_KEYS) {
    const { value, errors } = validate(k, defaultContent(k));
    assert.deepEqual(errors, {}, k);
    assert.deepEqual(value, site[k], k);
  }
});

test("content rules: locked fields hold, unknown fields go, bad values are named", () => {
  const f = defaultContent("founders") as unknown as { people: Record<string, unknown>[] };
  Object.assign(f.people[0], { name: "Someone Else", html: "<script>", photo: "https://example.com/x.jpg" });
  const r = validate("founders", f);
  assert.equal(r.value.people[0].name, "Bianca Caruthers");
  assert.ok(!("html" in r.value.people[0]));
  assert.deepEqual(Object.keys(r.errors), ["people.0.photo"]);

  assert.deepEqual(Object.keys(validate("faqs", { items: [{ q: "", a: "x".repeat(901) }] }).errors), ["items.0.q", "items.0.a"]);
  assert.ok(validate("announcement", { show: true, text: "Hi", link: "https://example.com", until: "" }).errors.link);
  assert.ok(validate("announcement", { show: true, text: "", link: "", until: "" }).errors.text);
  assert.ok(validate("learn", { ...defaultContent("learn"), cards: [] }).errors.cards);
  assert.equal(validate("sample_activities", defaultContent("sample_activities")).value.main.bands["2-3"].label, "Ages 2–3");
});

test("stored content that no longer fits falls back to the built-in wording", () => {
  assert.deepEqual(resolveContent([{ key: "faqs", content: { items: "nope" } }, { key: "gone", content: {} }]), resolveContent([]));
});

test("an announcement comes down after its last day, in Ohio time", () => {
  const a = { show: true, text: "Hello", link: "", until: "2026-12-23" };
  assert.equal(announcementOn(a, ohioToday(new Date("2026-12-24T04:59:00Z"))), true);
  assert.equal(announcementOn(a, ohioToday(new Date("2026-12-24T05:01:00Z"))), false);
  assert.equal(announcementOn({ ...a, show: false }, "2026-12-01"), false);
});

test("photo files lose their metadata and report their real size", () => {
  const seg = (m: number, body: number[]) => [0xff, m, 0, body.length + 2, ...body];
  const secret = [...Buffer.from("Exif GPS 39.96,-82.99")];
  const file = Uint8Array.from([0xff, 0xd8, ...seg(0xe0, [1, 2]), ...seg(0xe1, secret), ...seg(0xfe, secret),
    ...seg(0xc0, [8, 0x04, 0xb0, 0x03, 0xc0, 1, 1, 0x11, 0]), ...seg(0xda, [1, 1, 0, 0, 63, 0]), 1, 0xff, 0, 2, 0xff, 0xd9, ...secret]);
  const out = cleanJpeg(file)!;
  assert.deepEqual([out.width, out.height], [960, 1200]);
  assert.ok(!Buffer.from(out.bytes).includes("GPS"));
  assert.equal(cleanJpeg(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])), null);
  assert.equal(cleanJpeg(file.subarray(0, 40)), null);
});
