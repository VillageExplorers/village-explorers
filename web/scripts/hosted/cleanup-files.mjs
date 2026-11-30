/*
  Scheduled clean-up of unsent form files (daily once hosted). Deletes the
  database rows through cleanup_abandoned_form_files() as the server, then
  the stored objects. Safe to run any time: a file that was sent, or that a
  saved draft still uses, is never touched.

    npm run hosted:cleanup-files
*/
import { checkMarker, connect, supabase, targetEnvironment } from "./common.mjs";

const env = targetEnvironment();
const client = await connect();
await checkMarker(client, env);
const bucketName = process.env.SUPABASE_STORAGE_BUCKET ?? "family-files";
await client.query("begin");
const paths = (await client.query("select cleanup_abandoned_form_files() p")).rows.map((r) => r.p);
await client.query("commit");
await client.end();
if (paths.length) {
  const sb = await supabase();
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await sb.storage.from(bucketName).remove(paths.slice(i, i + 100));
    if (error) console.error(`Some files could not be removed: ${error.message}`);
  }
}
console.log(`Removed ${paths.length} unsent form file(s) from ${env}.`);
