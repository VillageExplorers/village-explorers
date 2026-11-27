/*
  Shared guards for the hosted (Supabase) scripts.

  Every script reads its settings from the environment, normally loaded from
  web/.env.hosted (git-ignored) with node's --env-file. Nothing here prints a
  key, a password or a connection string.
*/
import pg from "pg";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const WEB = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ENVIRONMENTS = ["development", "staging", "production"];

export function fail(msg) {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

export function requireEnv(name, { pattern, hint } = {}) {
  const v = process.env[name];
  if (!v) fail(`${name} is not set.${hint ? ` ${hint}` : ""}`);
  if (pattern && !pattern.test(v)) fail(`${name} doesn't look right.${hint ? ` ${hint}` : ""}`);
  return v;
}

export function targetEnvironment() {
  const e = requireEnv("VE_ENVIRONMENT", { hint: "Use development, staging or production." });
  if (!ENVIRONMENTS.includes(e)) fail("VE_ENVIRONMENT must be development, staging or production.");
  return e;
}

/** Hide the password and project host when a connection string must be mentioned. */
export function redact(url) {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.username ? "***@" : ""}${u.hostname.replace(/^[^.]+/, "***")}:${u.port || 5432}${u.pathname}`;
  } catch {
    return "(unparseable)";
  }
}

export async function connect(url = requireEnv("DATABASE_URL", { pattern: /^postgres(ql)?:\/\//, hint: "Use the Supabase connection string (session pooler or direct)." })) {
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const client = new pg.Client({
    connectionString: url,
    ssl: local ? undefined : { rejectUnauthorized: process.env.VE_DB_TLS_INSECURE !== "1" },
    application_name: "village-explorers-scripts",
  });
  await client.connect();
  return client;
}

export const OPS_DDL = `
  create schema if not exists ve_ops;
  revoke all on schema ve_ops from public;
  create table if not exists ve_ops.schema_migrations (
    version text primary key,
    checksum text not null,
    applied_at timestamptz not null default now()
  );
  -- One row naming this database's environment. Scripts compare it with
  -- VE_ENVIRONMENT, so staging settings can't be pointed at production.
  create table if not exists ve_ops.environment (
    one boolean primary key default true check (one),
    name text not null check (name in ('development', 'staging', 'production')),
    marked_at timestamptz not null default now()
  );
`;

/** The database's own environment marker; refuses to continue if it disagrees with VE_ENVIRONMENT. */
export async function checkMarker(client, env, { allowUnmarked = false } = {}) {
  const exists = (await client.query("select to_regclass('ve_ops.environment') is not null as ok")).rows[0].ok;
  const name = exists ? (await client.query("select name from ve_ops.environment")).rows[0]?.name : undefined;
  if (!name) {
    if (allowUnmarked) return null;
    fail("This database has no environment marker yet. Run the migrations first: npm run hosted:migrate -- --init");
  }
  if (name !== env) fail(`This database is marked "${name}" but VE_ENVIRONMENT is "${env}". Stopping.`);
  return name;
}

export function refuseProduction(env, what) {
  if (env === "production") fail(`${what} never runs against production.`);
}

export function migrationFiles() {
  const list = (dir) =>
    readdirSync(join(WEB, "db", dir))
      .filter((f) => f.endsWith(".sql"))
      .sort()
      .map((f) => ({ version: `${dir}/${f}`, path: join(WEB, "db", dir, f) }));
  return [...list("migrations"), ...list("supabase")].map((m) => {
    const sql = readFileSync(m.path, "utf8");
    return { ...m, sql, checksum: createHash("sha256").update(sql).digest("hex") };
  });
}

// The fictional accounts in db/seed/fictional.sql (fixed ids keep tests readable).
export function fictionalUsers() {
  const sql = readFileSync(join(WEB, "db", "seed", "fictional.sql"), "utf8");
  const block = sql.match(/insert into auth\.users \(id, email, email_confirmed_at\) values([\s\S]*?);/);
  if (!block) fail("Couldn't find the fictional users in db/seed/fictional.sql.");
  return [...block[1].matchAll(/\('([0-9a-f-]{36})', '([^']+)'/g)].map(([, id, email]) => ({ id, email }));
}

/** The seed without its auth.users insert (Supabase Auth creates those accounts). */
export function seedWithoutAuthUsers() {
  const sql = readFileSync(join(WEB, "db", "seed", "fictional.sql"), "utf8");
  return sql.replace(/insert into auth\.users \(id, email, email_confirmed_at\) values[\s\S]*?;\n/, "");
}

export async function supabase() {
  const { createClient } = await import("@supabase/supabase-js");
  const url = requireEnv("SUPABASE_URL", { pattern: /^https:\/\/[a-z0-9-]+\.supabase\.co$/, hint: "Project URL, e.g. https://abcd1234.supabase.co" });
  const key = requireEnv("SUPABASE_SERVICE_ROLE_KEY", { hint: "Project Settings → API keys → service_role / secret key. Keep it out of git." });
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function confirmFlag(flag) {
  if (!process.argv.includes(flag)) fail(`This changes data. Run again with ${flag} to confirm.`);
}
