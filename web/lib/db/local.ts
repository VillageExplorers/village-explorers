/*
  Local development database: real Postgres compiled to WebAssembly (PGlite),
  running in-process. No server, no account, no cost.

  It applies the same migrations a hosted Postgres would get, plus a
  local-only shim that stands in for the managed auth provider. Hosted
  environments must never load db/local/.
*/
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const dbDir = join(process.cwd(), "db");

function sqlFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => join(dir, f));
}

export type LocalDbOptions = {
  /** Directory for a persistent database. Omit for in-memory. */
  dataDir?: string;
  /** Load the fictional families. */
  seed?: boolean;
  /** Also load a working month of fictional activity (db/seed/operations.sql). The tests don't use it. */
  sampleActivity?: boolean;
};

export async function createLocalDb({ dataDir, seed = false, sampleActivity = false }: LocalDbOptions = {}): Promise<PGlite> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The local database must not run in production.");
  }
  const db = new PGlite(dataDir);
  await db.waitReady;
  const done = await db.query<{ exists: boolean }>(`select to_regclass('public.families') is not null as exists`);
  if (done.rows[0]?.exists) return db;

  for (const file of [...sqlFiles(join(dbDir, "local")), ...sqlFiles(join(dbDir, "migrations"))]) {
    await db.exec(readFileSync(file, "utf8"));
  }
  if (seed) await db.exec(readFileSync(join(dbDir, "seed", "fictional.sql"), "utf8"));
  if (seed && sampleActivity) await db.exec(readFileSync(join(dbDir, "seed", "operations.sql"), "utf8"));
  return db;
}
