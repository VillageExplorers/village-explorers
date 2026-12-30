/*
  Team access (migration 0009): only owners decide who is on the team, no one
  raises their own access, an owner always remains, and every admin page and
  action has a server-side guard. Fictional records only.
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { openTestDb, type TestDb } from "./harness.ts";
import { withUser, type Queryable } from "../../lib/db/withUser.ts";
import { X509Certificate } from "node:crypto";
import { databaseTls, SUPABASE_ROOT_CA } from "../../lib/db/tls.ts";
import { devMailboxEnabled } from "../../lib/server/env.ts";

const id = (s: string) => `00000000-0000-4000-8000-0000000000${s}`;
const U = { admin: id("a1"), educator: id("a2"), tech: id("a3"), bianca: id("a4"), alex: id("a5"), jet: id("a6"), morgan: id("b1") };

let db: TestDb;
before(async () => { db = await openTestDb(); });
after(() => db.close());

type Q = Queryable & { rollback(): Promise<void> };
async function as<R>(user: string, fn: (q: Queryable) => Promise<R>, aal: "aal1" | "aal2" = "aal2"): Promise<R> {
  let out!: R;
  await withUser(db, user, async (q) => { out = await fn(q); await (q as Q).rollback(); }, { aal })
    .catch((e) => { if (!/rollback/i.test(String(e?.message))) throw e; });
  return out;
}
async function refuses(q: Queryable, sql: string, params: unknown[], re: RegExp) {
  await q.query("savepoint r");
  try { await q.query(sql, params); } catch (e) {
    await q.query("rollback to savepoint r");
    assert.match(String((e as Error).message), re);
    return;
  }
  await q.query("release savepoint r");
  assert.fail(`expected ${re} from: ${sql}`);
}
async function asDb<T = Record<string, unknown>>(q: Queryable, sql: string, params: unknown[] = []) {
  await q.query("reset role");
  try { return (await q.query<T>(sql, params)).rows; } finally { await q.query("set local role authenticated"); }
}
const OWNERS_ONLY = /only an owner/;

test("team: nobody but an owner with two-step sign-in can change or list team access", async () => {
  for (const [who, aal] of [[U.admin, "aal2"], [U.educator, "aal2"], [U.jet, "aal2"], [U.morgan, "aal2"], [U.bianca, "aal1"]] as const) {
    await as(who, async (q) => {
      await refuses(q, "select set_team_access($1, 'owner')", [who === U.educator ? U.admin : U.educator], OWNERS_ONLY);
      await refuses(q, "select set_team_active($1, false)", [U.alex], OWNERS_ONLY);
      await refuses(q, "select reset_team_mfa($1)", [U.alex], OWNERS_ONLY);
      await refuses(q, "select add_team_member('morgan.fernhollow@test.invalid', 'Someone', 'owner')", [], OWNERS_ONLY);
      await refuses(q, "select * from team_overview()", [], OWNERS_ONLY);
    }, aal);
  }
});

test("team: an admin can't promote themselves or anyone else by writing to the table", async () => {
  for (const who of [U.admin, U.bianca]) {
    await as(who, async (q) => {
      await q.query("update staff_members set role = 'owner' where user_id = $1", [U.admin]);
      await q.query("delete from staff_members where user_id = $1", [U.alex]);
      await refuses(q, "insert into staff_members (user_id, role) values ($1, 'owner')", [U.morgan], /row-level security/);
      const rows = await asDb<{ role: string }>(q, "select role from staff_members where user_id in ($1, $2) order by role", [U.admin, U.alex]);
      assert.deepEqual(rows.map((r) => r.role), ["owner", "admin"]);
    });
  }
});

test("team: owners change others, never themselves; changes sign the person out and are audited", async () => {
  await as(U.bianca, async (q) => {
    for (const f of ["set_team_access($1, 'admin')", "set_team_active($1, false)", "reset_team_mfa($1)"]) {
      await refuses(q, `select ${f}`, [U.bianca], /can't change your own access/);
    }
    await refuses(q, "select set_team_access($1, 'superuser')", [U.admin], /choose a kind of access/);
    await asDb(q, "insert into ve_auth.sessions (user_id, token_hash, aal, expires_at) values ($1, 'team-test', 'aal2', now() + interval '1 hour')", [U.admin]);
    await q.query("select set_team_access($1, 'technical')", [U.admin]);
    const [m] = await asDb<{ role: string; technical: boolean; open: number; fams: number }>(q,
      `select role, technical, (select count(*)::int from ve_auth.sessions where user_id = $1 and revoked_at is null) open,
              (select count(*)::int from staff_assignments where staff_id = $1 and ended_at is null) fams from staff_members where user_id = $1`, [U.admin]);
    assert.deepEqual(m, { role: "educator", technical: true, open: 0, fams: 0 });
    const [a] = await asDb<{ n: number }>(q, "select count(*)::int n from audit_log where actor_id = $1 and entity = 'staff_members' and action = 'update'", [U.bianca]);
    assert.ok(a.n >= 1);
  });
});

test("team: removing access ends families and sessions; restoring starts without families", async () => {
  await as(U.alex, async (q) => {
    await q.query("select set_team_active($1, false)", [U.educator]);
    const state = async () => (await asDb<{ active: boolean; claim: boolean; fams: number }>(q,
      `select active, claim_by is not null claim, (select count(*)::int from staff_assignments where staff_id = $1 and ended_at is null) fams
       from staff_members where user_id = $1`, [U.educator]))[0];
    assert.deepEqual(await state(), { active: false, claim: false, fams: 0 });
    await refuses(q, "select reset_team_mfa($1)", [U.educator], /restore this person's access first/);
    await q.query("select set_team_active($1, true)", [U.educator]);
    assert.deepEqual(await state(), { active: true, claim: true, fams: 0 });
  });
});

test("team: a new teammate gets 7 days, and a family email is refused", async () => {
  await as(U.bianca, async (q) => {
    await refuses(q, "select add_team_member('morgan.fernhollow@test.invalid', 'Morgan', 'admin')", [], /family account/);
    await refuses(q, "select add_team_member('admin@test.villageexplorers.invalid', 'Again', 'admin')", [], /already on the team/);
    const who = await db.accounts.create("new.teammate@test.villageexplorers.invalid", { confirmed: false, tx: q });
    await q.query("select add_team_member(' New.Teammate@test.villageexplorers.invalid ', 'New Teammate', 'educator')");
    const m = (await q.query<{ access: string; days: number; mfa: boolean }>(
      "select access, extract(day from claim_by - now() + interval '1 minute')::int days, mfa from team_overview() where user_id = $1", [who])).rows[0];
    assert.deepEqual(m, { access: "educator", days: 7, mfa: false });
  });
});

test("team: resetting two-step sign-in clears the authenticator and recovery codes, and is audited", async () => {
  await as(U.bianca, async (q) => {
    await asDb(q, "insert into ve_auth.mfa_factors (user_id, secret_enc, verified_at) values ($1, 'x', now()) on conflict (user_id) do nothing", [U.alex]);
    await asDb(q, "insert into ve_auth.recovery_codes (user_id, code_hash) values ($1, 'x')", [U.alex]);
    await q.query("select reset_team_mfa($1)", [U.alex]);
    const [r] = await asDb<{ f: number; c: number; a: number }>(q,
      `select (select count(*)::int from ve_auth.mfa_factors where user_id = $1) f, (select count(*)::int from ve_auth.recovery_codes where user_id = $1) c,
              (select count(*)::int from audit_log where action = 'reset' and entity = 'mfa' and entity_id = $1::text) a`, [U.alex]);
    assert.deepEqual(r, { f: 0, c: 0, a: 1 });
  });
});

test("test mailbox: never available on a deployed build, even one marked development", () => {
  // env.ts reads NODE_ENV once at start-up, so the deployed case is checked in its source.
  assert.match(readFileSync(join("lib", "server", "env.ts"), "utf8"), /return !isProduction && \(env === "local" \|\| env === "development"\)/);
  const mode = process.env.VE_EMAIL_MODE;
  process.env.VE_EMAIL_MODE = "resend";
  assert.equal(devMailboxEnabled(), false);
  if (mode === undefined) delete process.env.VE_EMAIL_MODE; else process.env.VE_EMAIL_MODE = mode;
});

test("database connections are verified, and trust Supabase's own root certificate", () => {
  const cert = new X509Certificate(SUPABASE_ROOT_CA);
  assert.match(cert.subject, /Supabase Root 2021 CA/);
  assert.equal(cert.fingerprint256, "80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA");
  const tls = databaseTls("postgresql://u:p@aws-1-us-west-2.pooler.supabase.com:6543/postgres");
  assert.equal(tls?.rejectUnauthorized, true);
  assert.ok(tls?.ca.includes(SUPABASE_ROOT_CA));
  // A password can't talk its way into the "this machine" exception.
  assert.ok(databaseTls("postgresql://u:localhost@db.example.com:5432/postgres"));
});

// ---------- Every admin page and action is guarded on the server ----------
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : [join(dir, d.name)]));

test("guards: every admin page checks the session itself, and every admin action does too", () => {
  const all = files(join("app", "admin"));
  const pages = all.filter((f) => /(page|layout)\.tsx$/.test(f));
  assert.ok(pages.length > 25);
  for (const f of pages) assert.match(readFileSync(f, "utf8"), /await require(Staff|Owner)\(/, `${f} has no server-side guard`);
  for (const f of all.filter((x) => /actions\.ts$/.test(x))) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /^"use server";/);
    // The website editor's own guard has to rest on the staff check.
    if (src.includes("requireWebsiteEditor")) assert.match(src, /function requireWebsiteEditor\([^]*?await requireStaff\([^]*?\n}/);
    for (const body of src.split(/^export async function /m).slice(1)) {
      assert.match(body, /\b(requireStaff|requireOwner|requireWebsiteEditor|runStaff|run)\(/, `${f}: ${body.split("(")[0]} has no server-side guard`);
    }
  }
});
