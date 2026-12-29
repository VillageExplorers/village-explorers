/*
  The app's database handle.

  Locally (no DATABASE_URL) this is PGlite, real Postgres in-process, with
  the fictional seed, persisted under .data/. With DATABASE_URL set it is the
  hosted Supabase Postgres (lib/db/hosted.ts). Both go through the same
  withUser() gate, so row-level security behaves identically.

  The hosted adapter only runs when VE_ENVIRONMENT names the environment
  (development, staging or production), so a stray DATABASE_URL can't point a
  developer's machine at the wrong project by accident.
*/
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { writeSeedFiles } from "./seedFiles";
import { createLocalDb } from "./local";
import { createHostedDb } from "./hosted";
import { withUser, type Assurance, type Queryable, type TransactionalDb } from "./withUser";
import { DATA_DIR, environment } from "@/lib/server/env";

type AppDb = Queryable & TransactionalDb;
const g = globalThis as unknown as { __veDb?: Promise<AppDb> };

export const isHosted = () => Boolean(process.env.DATABASE_URL);

export function database(): Promise<AppDb> {
  g.__veDb ??= (async (): Promise<AppDb> => {
    if (isHosted()) {
      environment(); // throws unless VE_ENVIRONMENT is set to a known value
      return createHostedDb(process.env.DATABASE_URL!);
    }
    mkdirSync(DATA_DIR, { recursive: true });
    const dir = join(DATA_DIR, "pglite");
    const fresh = !existsSync(dir);
    const db = await createLocalDb({ dataDir: dir, seed: true, sampleActivity: true });
    if (fresh) await writeSeedFiles(db);
    return db;
  })().catch((e) => {
    g.__veDb = undefined; // let the next request retry
    throw e;
  });
  return g.__veDb;
}

export type SessionUser = { id: string; aal: Assurance };

/** Every family or staff data query goes through here: row-level security applies. */
export async function asUser<R>(user: SessionUser, fn: (q: Queryable) => Promise<R>): Promise<R> {
  return withUser(await database(), user.id, fn, { aal: user.aal });
}

/**
 * Owner connection for the sign-in service, file bookkeeping, inquiries and
 * notifications only. Never use it to read or write family records on behalf
 * of a request, and never call it inside an asUser() callback (run it after
 * the transaction commits instead).
 */
export async function serviceDb(): Promise<Queryable> {
  return database();
}
