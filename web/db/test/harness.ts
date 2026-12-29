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
import { databaseTls } from "../../lib/db/tls.ts";
import { createLocalDb } from "../../lib/db/local.ts";

/**
 * Sign-in accounts for a test. Locally they are rows in the auth shim (rolled
 * back with the test). Hosted, they are created through Supabase Auth's
 * supported admin API, never by inserting into Supabase-managed tables, and
 * deleted again when the test file closes.
 */
export type TestAccounts = {
  create(email: string, opts?: { id?: string; confirmed?: boolean; tx?: Queryable }): Promise<string>;
  confirm(id: string, opts?: { tx?: Queryable }): Promise<void>;
};

export type TestDb = Queryable & TransactionalDb & { close(): Promise<void>; target: "local" | "hosted"; accounts: TestAccounts };

/** Run owner-level setup SQL from inside a test transaction that is acting as a user. */
async function asOwnerIn(tx: Queryable | undefined, db: Queryable, sql: string, params: unknown[]) {
  if (!tx) return db.query(sql, params);
  await tx.query("reset role");
  try {
    return await tx.query(sql, params);
  } finally {
    await tx.query("set local role authenticated");
  }
}

function localAccounts(db: Queryable): TestAccounts {
  return {
    async create(email, { id, confirmed = true, tx } = {}) {
      const { rows } = await asOwnerIn(tx, db,
        `insert into auth.users (id, email, email_confirmed_at) values (coalesce($1::uuid, gen_random_uuid()), $2, case when $3 then now() end) returning id`,
        [id ?? null, email, confirmed]) as { rows: { id: string }[] };
      return rows[0].id;
    },
    async confirm(id, { tx } = {}) {
      await asOwnerIn(tx, db, "update auth.users set email_confirmed_at = now() where id = $1", [id]);
    },
  };
}

export async function openTestDb(): Promise<TestDb> {
  if (process.env.VE_TEST_TARGET !== "hosted") {
    const db = await createLocalDb({ seed: true });
    // PGlite has its own close()
    return Object.assign(db, { target: "local" as const, accounts: localAccounts(db as unknown as Queryable) }) as unknown as TestDb;
  }

  const env = process.env.VE_ENVIRONMENT;
  if (env !== "development" && env !== "staging") throw new Error("Hosted tests run only against development or staging.");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required for hosted tests.");
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const client = new pg.Client({ connectionString: url, ssl: databaseTls(url) });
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
  // Real team accounts step aside for the tests, which expect only the fictional
  // team. This is inside the transaction, so nobody's access really changes.
  await client.query("update staff_members set active = false where user_id in (select id from auth.users where email not like '%.invalid')");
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

  // Supabase Auth's admin API for test accounts (fictional .invalid addresses only).
  // The offline rehearsal has no Auth service, so there (and only on localhost)
  // the auth shim's table stands in.
  const created: string[] = [];
  let sbClient: any = null; // eslint-disable-line @typescript-eslint/no-explicit-any
  const sb = async () => {
    if (!sbClient) {
      // @ts-expect-error: a plain .mjs script shared with the hosted tooling (untyped).
      const { supabase } = await import("../../scripts/hosted/common.mjs");
      sbClient = await supabase();
    }
    return sbClient;
  };
  const accounts: TestAccounts = process.env.VE_AUTH_REHEARSAL === "1" && local ? localAccounts({ query: topLevel }) : {
    async create(email, { id, confirmed = true } = {}) {
      if (!email.endsWith(".invalid")) throw new Error("Hosted test accounts must use a reserved .invalid address.");
      const { data, error } = await (await sb()).auth.admin.createUser({ ...(id ? { id } : {}), email, email_confirm: confirmed });
      if (error || !data.user) throw new Error(`Couldn't create test account ${email}: ${error?.message}`);
      created.push(data.user.id);
      return data.user.id;
    },
    async confirm(id) {
      const { error } = await (await sb()).auth.admin.updateUserById(id, { email_confirm: true });
      if (error) throw new Error(`Couldn't confirm test account: ${error.message}`);
    },
  };

  return {
    target: "hosted",
    accounts,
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
      for (const u of created) await (await sb()).auth.admin.deleteUser(u).catch(() => {});
    },
  };
}
