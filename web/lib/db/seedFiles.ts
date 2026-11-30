/*
  Writes the placeholder files for the fictional seed documents into local
  storage. The hosted seed (scripts/hosted/seed.mjs) uploads the same files
  to Supabase Storage.
*/
import type { Queryable } from "./withUser";
import { putFile } from "@/lib/storage";
import { placeholderFile } from "./placeholders";

export async function writeSeedFiles(q: Queryable) {
  const { rows } = await q.query<{ storage_path: string }>(
    "select storage_path from documents union all select storage_path from library_files order by 1");
  let i = 0;
  for (const { storage_path } of rows) {
    await putFile(storage_path, placeholderFile(storage_path, storage_path.endsWith(".pdf") ? 0 : i++));
  }
}
