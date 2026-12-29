/*
  Rehearsal of the hosted path, with no account and no network.

  Starts a throwaway Postgres server on this machine (PGlite behind the
  Postgres wire protocol), gives it the few pieces a Supabase project already
  has (auth.users, the anon/authenticated roles, storage.buckets), then runs
  the real hosted tools against it through node-postgres:

    1. scripts/hosted/migrate.mjs --dry-run, --init, and a second run (no-op)
    2. the fictional seed (SQL only; Supabase Auth isn't available offline)
    3. every database test in hosted mode (one rolled-back transaction)
    4. checks that the tests left the data exactly as it was

  What it can't cover: Supabase Auth's API (codes, account creation), Storage
  and the Data API. Those are checked by hosted:check and the end-to-end run
  once the development project exists.

    npm run hosted:rehearse
*/
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { WEB } from "./common.mjs";

const port = 55432 + Math.floor(Math.random() * 1000);
const db = new PGlite();
await db.waitReady;
await db.exec(readFileSync(join(WEB, "db", "local", "0000_local_auth_shim.sql"), "utf8"));
await db.exec(`
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now());
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
`);
const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1" });
await server.start();

const url = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`;
const env = { ...process.env, DATABASE_URL: url, VE_ENVIRONMENT: "development", VE_AUTH_SECRET: "rehearsal-".padEnd(40, "x") };
let failures = 0;
const step = (label, ok, detail = "") => {
  console.log(`${ok ? "✔" : "✖"} ${label}${!ok && detail ? `\n    ${detail.split("\n").slice(-15).join("\n    ")}` : ""}`);
  if (!ok) failures++;
};
// Async on purpose: the database server lives in this process, so blocking here would deadlock.
const run = (args, extra = {}) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: WEB, env: { ...env, ...extra } });
    let stdout = "", stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });

try {
  let r = await run(["scripts/hosted/migrate.mjs", "--dry-run"]);
  step("Dry run lists every migration without changing anything", r.status === 0 && /would apply migrations\/0005/.test(r.stdout), r.stdout + r.stderr);

  r = await run(["scripts/hosted/migrate.mjs"]);
  step("Refuses to run on an unmarked database without --init", r.status !== 0 && /--init/.test(r.stderr), r.stdout + r.stderr);

  r = await run(["scripts/hosted/migrate.mjs", "--init"]);
  step("First run applies all migrations and marks the database", r.status === 0 && /Applied \d+ migration/.test(r.stdout), r.stdout + r.stderr);

  r = await run(["scripts/hosted/migrate.mjs"]);
  step("Second run is a no-op", r.status === 0 && /Up to date/.test(r.stdout), r.stdout + r.stderr);

  r = await run(["scripts/hosted/migrate.mjs"], { VE_ENVIRONMENT: "staging" });
  step("Refuses staging settings pointed at a development database", r.status !== 0 && /marked "development"/.test(r.stderr), r.stdout + r.stderr);

  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query(readFileSync(join(WEB, "db", "seed", "fictional.sql"), "utf8"));
  const bucket = (await c.query("select public from storage.buckets where id = 'family-files'")).rows[0];
  step("Private family-files bucket created", bucket && bucket.public === false);
  const before = (await c.query(`select (select count(*) from families) f, (select count(*) from audit_log) a,
                                        (select count(*) from auth.users) u, (select count(*) from invitations) i`)).rows[0];
  await c.end();

  const testFiles = readdirSync(join(WEB, "db", "test")).filter((f) => f.endsWith(".test.ts")).map((f) => join("db", "test", f));
  r = await run(["--test", "--test-reporter=spec", "--test-concurrency=1", ...testFiles], { VE_TEST_TARGET: "hosted", VE_AUTH_REHEARSAL: "1" });
  const summary = (r.stdout.match(/ℹ pass (\d+)[\s\S]*?ℹ fail (\d+)/) ?? []).slice(1).map(Number);
  step(`Database tests in hosted mode over node-postgres: ${summary[0] ?? 0} passed, ${summary[1] ?? "?"} failed`,
    r.status === 0 && summary[1] === 0,
    (r.stdout + r.stderr).split(/\r?\n/).filter((l) => /^✖|^\s+(\w*Error\b|error:|message:|detail:)|^\s+at .*test\.ts/.test(l)).slice(0, 30).join("\n"));

  const c2 = new pg.Client({ connectionString: url });
  await c2.connect();
  const after = (await c2.query(`select (select count(*) from families) f, (select count(*) from audit_log) a,
                                       (select count(*) from auth.users) u, (select count(*) from invitations) i`)).rows[0];
  await c2.end();
  step("Hosted-mode tests left the data exactly as it was", JSON.stringify(before) === JSON.stringify(after),
    `before ${JSON.stringify(before)} after ${JSON.stringify(after)}`);

  r = await run(["--test", "db/test/access.test.ts"], { VE_TEST_TARGET: "hosted", VE_ENVIRONMENT: "production" });
  step("Hosted-mode tests refuse production", r.status !== 0 && /development or staging/.test(r.stdout + r.stderr), r.stdout + r.stderr);

  r = await run(["scripts/hosted/seed.mjs", "--confirm-fictional-seed"], { VE_ENVIRONMENT: "production" });
  step("The fictional seed refuses production", r.status !== 0 && /never runs against production/.test(r.stderr), r.stdout + r.stderr);

  r = await run(["scripts/hosted/check.mjs"], { SUPABASE_URL: "https://rehearsal.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "x", VE_APP_ORIGIN: "http://localhost:4500" });
  const lines = r.stdout.split("\n").filter((l) => /PASS|FAIL/.test(l));
  const dbFails = lines.filter((l) => /FAIL/.test(l));
  step(`Readiness check: database checks pass (${lines.length - dbFails.length} passed)`, dbFails.length === 0, r.stdout + r.stderr);
} finally {
  await server.stop();
  await db.close();
}
console.log(failures ? `\n${failures} rehearsal step(s) failed` : "\nRehearsal passed.");
process.exit(failures ? 1 : 0);
