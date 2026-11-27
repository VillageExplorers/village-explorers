/*
  The app's database handle.

  Locally this is PGlite (real Postgres in-process) with the fictional seed,
  persisted under .data/. A hosted Supabase database plugs in here; until a
  hosted test project is approved and created, DATABASE_URL must stay unset.
*/
import type { PGlite } from "@electric-sql/pglite";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { writeSeedFiles } from "./seedFiles";
import { createLocalDb } from "./local";
import { withUser, type Assurance, type Queryable } from "./withUser";
import { DATA_DIR } from "@/lib/server/env";

const g = globalThis as unknown as { __veDb?: Promise<PGlite> };

export function database(): Promise<PGlite> {
  if (process.env.DATABASE_URL) {
    throw new Error("Hosted database adapter is not enabled in this build (see docs/ARCHITECTURE.md, D13).");
  }
  g.__veDb ??= (async () => {
    mkdirSync(DATA_DIR, { recursive: true });
    const dir = join(DATA_DIR, "pglite");
    const fresh = !existsSync(dir);
    const db = await createLocalDb({ dataDir: dir, seed: true });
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
 * Owner connection for the sign-in service and file storage bookkeeping only.
 * Never use it to read or write family records on behalf of a request.
 */
export async function serviceDb(): Promise<Queryable> {
  return database();
}
