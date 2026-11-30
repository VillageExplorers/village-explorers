/*
  Load the FICTIONAL test families into a hosted development or staging
  project, so the 27 database tests and the end-to-end walkthrough can run
  there exactly as they do locally. Refuses production, and refuses a
  database whose environment marker disagrees with VE_ENVIRONMENT.

    npm run hosted:seed -- --confirm-fictional-seed
        first load (stops if families already exist)
    npm run hosted:seed -- --reset --confirm-fictional-seed
        wipe ALL app data in this dev/staging project, then reload

  Steps:
  1. (reset) delete app rows, sign-in state, stored files and the fictional
     Supabase Auth accounts.
  2. Create the fictional accounts in Supabase Auth with the seed's fixed ids,
     marked as verified (they are .invalid addresses; nothing is emailed).
  3. Run db/seed/fictional.sql minus its auth.users insert.
  4. Upload placeholder drawings and a one-page PDF for the seed documents.
*/
import { checkMarker, confirmFlag, connect, fail, fictionalUsers, refuseProduction, seedWithoutAuthUsers, supabase, targetEnvironment } from "./common.mjs";
import { placeholderFile } from "../../lib/db/placeholders.ts";

const env = targetEnvironment();
refuseProduction(env, "Loading fictional test data");
confirmFlag("--confirm-fictional-seed");
const reset = process.argv.includes("--reset");
const bucketName = process.env.SUPABASE_STORAGE_BUCKET ?? "family-files";

const client = await connect();
const sb = await supabase();
try {
  await checkMarker(client, env);
  const families = Number((await client.query("select count(*) n from families")).rows[0].n);
  if (families && !reset) fail(`This ${env} database already has ${families} families. Use --reset to wipe and reload.`);

  const users = fictionalUsers();
  if (reset) {
    console.log("Wiping app data …");
    const paths = (await client.query("select storage_path from documents union all select storage_path from library_files")).rows.map((r) => r.storage_path);
    for (let i = 0; i < paths.length; i += 100) await sb.storage.from(bucketName).remove(paths.slice(i, i + 100));
    // truncate skips the append-only row triggers; this is a test project being rebuilt.
    // operating_costs is real configuration, so keep it across the wipe.
    await client.query("create temp table keep_costs as select * from operating_costs");
    await client.query(`truncate families, profiles, master_resources, membership_plans, form_templates, inquiries,
                        audit_log, ve_auth.otp_requests, ve_auth.sessions, ve_auth.mfa_factors,
                        ve_auth.recovery_codes, ve_auth.rate_events, ve_auth.email_outbox restart identity cascade`);
    await client.query("update keep_costs set updated_by = null");
    await client.query("insert into operating_costs select * from keep_costs on conflict do nothing");
    // Accounts created during earlier test runs (invitations) plus the fixed fictional ones.
    const extra = (await client.query(`select id, email from auth.users where email like '%.invalid'`)).rows;
    for (const u of [...users, ...extra]) {
      const { error } = await sb.auth.admin.deleteUser(u.id);
      if (error && !/not.?found/i.test(error.message)) fail(`Couldn't delete test account ${u.email}: ${error.message}`);
    }
  }

  console.log(`Creating ${users.length} fictional accounts in Supabase Auth …`);
  for (const u of users) {
    if (!u.email.endsWith(".invalid")) fail(`Seed account ${u.email} is not a reserved .invalid address. Stopping.`);
    const { error } = await sb.auth.admin.createUser({ id: u.id, email: u.email, email_confirm: true });
    if (error && !/already/i.test(error.message)) fail(`Couldn't create ${u.email}: ${error.message}`);
  }

  console.log("Loading fictional families …");
  await client.query("begin");
  try {
    await client.query(seedWithoutAuthUsers());
    await client.query("commit");
  } catch (e) {
    await client.query("rollback");
    fail(`Seed failed: ${e.message}`);
  }

  console.log("Uploading placeholder files …");
  const docs = (await client.query("select storage_path from documents union all select storage_path from library_files order by 1")).rows;
  let i = 0;
  for (const { storage_path } of docs) {
    const bytes = placeholderFile(storage_path, storage_path.endsWith(".pdf") ? 0 : i++);
    const type = storage_path.endsWith(".pdf") ? "application/pdf" : "image/png";
    const { error } = await sb.storage.from(bucketName).upload(storage_path, bytes, { contentType: type, upsert: true });
    if (error) fail(`Upload failed for a seed file: ${error.message}`);
  }
  console.log(`\nDone. ${env} now holds the fictional families only.`);
} finally {
  await client.end();
}
