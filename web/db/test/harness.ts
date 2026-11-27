/*
  The database the authorization tests run against.

  - Default: a fresh in-memory local Postgres (PGlite) with the fictional seed.
  - VE_TEST_TARGET=hosted: the hosted development or staging project in
    DATABASE_URL, loaded with the same fictional seed (npm run hosted:seed).
    The whole test file runs inside ONE transaction that is rolled back at
    the end, and each test's own transaction is a savepoint inside it, so the
    hosted data is exactly the same after the run as before. Production is
    refused, and so is a database whose environment marker disagrees with
    VE_ENVIRONMENT.
*/
import pg from "pg";
import type { Queryable, TransactionalDb } from "../../lib/db/withUser.ts";
import { createLocalDb } from "../../lib/db/local.ts";

export type TestDb = Queryable & TransactionalDb & { close(): Promise<void>; target: "local" | "hosted" };

export async function openTestDb(): Promise<TestDb> {
  if (process.env.VE_TEST_TARGET !== "hosted") {
    const db = await createLocalDb({ seed: true });
    return Object.assign(db, { target: "local" as const }) as unknown as TestDb; // PGlite has its own close()
  }

  const env = process.env.VE_ENVIRONMENT;
  if (env !== "development" && env !== "staging") throw new Error("Hosted tests run only against development or staging.");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required for hosted tests.");
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const client = new pg.Client({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: process.env.VE_DB_TLS_INSECURE !== "1" } });
  await client.connect();
  const marker = (await client.query("select name from ve_ops.environment")).rows[0]?.name;
  if (marker !== env) {
    await client.end();
    throw new Error(`Database is marked "${marker ?? "nothing"}", not "${env}". Stopping.`);
  }
  const seeded = Number((await client.query("select count(*) n from families")).rows[0].n);
  if (!seeded) {
    await client.end();
    throw new Error("The hosted database has no fictional families. Run: npm run hosted:seed -- --confirm-fictional-seed");
  }

  await client.query("begin");
  let n = 0;
  const run: Queryable["query"] = async <T,>(sql: string, params?: unknown[]) =>
    ({ rows: (await client.query(sql, params as unknown[] | undefined)).rows as T[] });
  // Back to the owner role with no user claims, for setup queries between tests.
  const reset = async () => {
    await client.query("reset role");
    await client.query("select set_config('request.jwt.claims', '', true)");
  };

  // A failing owner-level query must not abort the file-wide transaction,
  // so each one outside a test transaction gets its own savepoint.
  let q = 0;
  const topLevel: Queryable["query"] = async <T,>(sql: string, params?: unknown[]) => {
    const sp = `q${++q}`;
    await client.query(`savepoint ${sp}`);
    try {
      const out = await run<T>(sql, params);
      await client.query(`release savepoint ${sp}`);
      return out;
    } catch (e) {
      await client.query(`rollback to savepoint ${sp}`);
      throw e;
    }
  };

  return {
    target: "hosted",
    query: topLevel,
    async transaction<R>(fn: (tx: Queryable & { rollback(): Promise<void> }) => Promise<R>): Promise<R> {
      const sp = `t${++n}`;
      await client.query(`savepoint ${sp}`);
      let done = false;
      try {
        const out = await fn({
          query: run,
          async rollback() {
            if (done) return;
            done = true;
            await client.query(`rollback to savepoint ${sp}`);
          },
        });
        if (!done) {
          done = true;
          await client.query(`release savepoint ${sp}`);
        }
        await reset();
        return out;
      } catch (e) {
        if (!done) await client.query(`rollback to savepoint ${sp}`).catch(() => {});
        await reset().catch(() => {});
        throw e;
      }
    },
    async close() {
      await client.query("rollback").catch(() => {});
      await client.end();
    },
  };
}
