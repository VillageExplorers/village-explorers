/*
  Hosted Postgres (Supabase) through node-postgres.

  It exposes the same two methods the app uses on the local database:
  query() for owner-level bookkeeping and transaction() for withUser(), which
  drops to the "authenticated" role so row-level security applies exactly as
  it does locally.

  DATABASE_URL should be Supabase's connection pooler in session mode (port
  5432) or the direct connection. Transaction mode (6543) also works because
  every per-user setting is "set local" inside a transaction.
*/
import { Pool, type PoolClient } from "pg";
import type { Queryable, TransactionalDb } from "./withUser";

export type HostedDb = Queryable & TransactionalDb & { end(): Promise<void> };

export function createHostedDb(connectionString: string, opts: { max?: number } = {}): HostedDb {
  const pool = new Pool({
    connectionString,
    max: opts.max ?? 5,
    // Supabase requires TLS. Its certificate chain is public, so verify it unless told otherwise.
    ssl: /localhost|127\.0\.0\.1/.test(connectionString) ? undefined : { rejectUnauthorized: process.env.VE_DB_TLS_INSECURE !== "1" },
    idleTimeoutMillis: 30_000,
    application_name: "village-explorers",
  });

  const asQueryable = (c: Pool | PoolClient): Queryable => ({
    async query<T>(sql: string, params?: unknown[]) {
      const r = await c.query(sql, params as unknown[] | undefined);
      return { rows: r.rows as T[] };
    },
  });

  return {
    ...asQueryable(pool),
    async transaction<R>(fn: (tx: Queryable & { rollback(): Promise<void> }) => Promise<R>): Promise<R> {
      const client = await pool.connect();
      let finished = false;
      try {
        await client.query("begin");
        const tx = {
          ...asQueryable(client),
          async rollback() {
            if (finished) return;
            finished = true;
            await client.query("rollback");
          },
        };
        const out = await fn(tx);
        if (!finished) {
          finished = true;
          await client.query("commit");
        }
        return out;
      } catch (e) {
        if (!finished) await client.query("rollback").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    end: () => pool.end(),
  };
}
