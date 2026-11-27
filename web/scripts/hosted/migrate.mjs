/*
  Apply the database migrations to a hosted Supabase project, in order:
    db/migrations/*.sql  (the same files local development runs)
    db/supabase/*.sql    (Supabase-only: the private storage bucket)
  db/local/ is never applied to a hosted database.

  Each file runs in its own transaction and is recorded with a checksum in
  ve_ops.schema_migrations. A file that changed after it was applied stops
  the run: write a new migration instead of editing an applied one.

    npm run hosted:migrate -- --dry-run     list what would run
    npm run hosted:migrate -- --init        first run: also marks the database with VE_ENVIRONMENT
    npm run hosted:migrate                  apply pending migrations
*/
import { OPS_DDL, checkMarker, connect, fail, migrationFiles, redact, targetEnvironment } from "./common.mjs";

const env = targetEnvironment();
const dry = process.argv.includes("--dry-run");
const init = process.argv.includes("--init");
const client = await connect();
console.log(`Environment: ${env}\nDatabase:    ${redact(process.env.DATABASE_URL)}\n`);

try {
  // Preflight: is this a Supabase database, and can the migration role do its job?
  const pre = (
    await client.query(`
      select to_regclass('auth.users') is not null as auth_users,
             to_regclass('storage.buckets') is not null as storage,
             exists (select 1 from pg_roles where rolname = 'authenticated') as role_authenticated,
             exists (select 1 from pg_roles where rolname = 'anon') as role_anon,
             (select rolbypassrls or rolsuper from pg_roles where rolname = current_user) as bypass_rls,
             current_user as role`)
  ).rows[0];
  const problems = [
    !pre.auth_users && "auth.users is missing (is this a Supabase project?)",
    !pre.storage && "storage.buckets is missing (Supabase Storage)",
    !pre.role_authenticated && "the authenticated role is missing",
    !pre.role_anon && "the anon role is missing",
    !pre.bypass_rls && `the role "${pre.role}" can't bypass row-level security; connect as the postgres role`,
  ].filter(Boolean);
  if (problems.length) fail(`Preflight failed:\n  - ${problems.join("\n  - ")}`);

  if (!dry) await client.query(OPS_DDL);
  const marker = await checkMarker(client, env, { allowUnmarked: init || dry });
  if (!marker && !dry) {
    await client.query("insert into ve_ops.environment (name) values ($1)", [env]);
    console.log(`Marked this database as "${env}".`);
  }

  const applied = new Map();
  if ((await client.query("select to_regclass('ve_ops.schema_migrations') is not null as ok")).rows[0].ok) {
    for (const r of (await client.query("select version, checksum from ve_ops.schema_migrations")).rows) applied.set(r.version, r.checksum);
  }

  const files = migrationFiles();
  const changed = files.filter((f) => applied.has(f.version) && applied.get(f.version) !== f.checksum);
  if (changed.length) fail(`Already-applied migrations were edited:\n  - ${changed.map((f) => f.version).join("\n  - ")}\nAdd a new migration instead.`);

  const pending = files.filter((f) => !applied.has(f.version));
  if (!pending.length) {
    console.log(`Up to date: ${files.length} migrations applied.`);
  }
  for (const f of pending) {
    if (dry) {
      console.log(`  would apply ${f.version}`);
      continue;
    }
    process.stdout.write(`  applying ${f.version} … `);
    await client.query("begin");
    try {
      await client.query(f.sql);
      await client.query("insert into ve_ops.schema_migrations (version, checksum) values ($1, $2)", [f.version, f.checksum]);
      await client.query("commit");
      console.log("done");
    } catch (e) {
      await client.query("rollback");
      console.log("FAILED");
      fail(`${f.version}: ${e.message}`);
    }
  }
  if (dry) console.log(`\n${pending.length} pending, nothing changed (dry run).`);
  else if (pending.length) console.log(`\nApplied ${pending.length} migration(s).`);
} finally {
  await client.end();
}
