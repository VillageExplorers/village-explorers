/*
  One command to validate a hosted environment once credentials are in
  web/.env.hosted. Read-only apart from the database tests, which run in a
  transaction that is rolled back (and create then delete their own
  fictional Supabase Auth accounts).

    npm run hosted:validate

  Steps, stopping at the first failure:
    1. hosted:check     settings, migrations, RLS, grants, bucket, Auth API, launch guards
    2. test:db:hosted   every database test against the real project
  Then prints what to run by hand: the end-to-end walkthrough against
  dev:hosted, which exercises sign-in codes, MFA, invitations and private
  file downloads through Supabase itself.
*/
import { spawnSync } from "node:child_process";
import { WEB } from "./common.mjs";

const run = (label, script) => {
  console.log(`\n=== ${label} ===`);
  const r = spawnSync(process.execPath, ["--env-file-if-exists=.env.hosted", script], { cwd: WEB, stdio: "inherit" });
  if (r.status !== 0) {
    console.error(`\n${label} failed. Fix it before going further; nothing else was run.`);
    process.exit(r.status ?? 1);
  }
};
run("Readiness check", "scripts/hosted/check.mjs");
run("Database tests against the hosted project", "scripts/hosted/test-db.mjs");
console.log(`
All automatic checks passed. Finish by hand (about 20 minutes):
  1. npm run dev:hosted        (in one terminal)
  2. npm run test:e2e          (in another; sign-in codes come from Supabase Auth)
  3. Sign in as a fictional staff account and complete MFA on a real phone.
  4. Open a private file, then remove that person's access and open it again: it must say "not found".
Record the results in docs/OPERATIONAL-READINESS-REPORT.md.`);
