/*
  Readiness check for a hosted environment. Read-only: changes nothing.
  Prints a plain PASS / FAIL / WARN list, so someone who doesn't read code
  can see whether the project is set up safely.

    npm run hosted:check
*/
import { checkMarker, connect, migrationFiles, redact, targetEnvironment } from "./common.mjs";

const results = [];
const add = (status, label, detail = "") => results.push({ status, label, detail });
const pass = (label, detail) => add("PASS", label, detail);
const failed = (label, detail) => add("FAIL", label, detail);
const warn = (label, detail) => add("WARN", label, detail);
const check = (ok, label, detail, level = "FAIL") => (ok ? pass(label) : add(level, label, detail));

const env = targetEnvironment();
console.log(`Readiness check for ${env}: ${redact(process.env.DATABASE_URL ?? "")}\n`);

// ---------- Settings ----------
const secret = process.env.VE_AUTH_SECRET ?? "";
check(secret.length >= 32, "VE_AUTH_SECRET is set (32+ characters)", "Generate one: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"");
check(/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(process.env.SUPABASE_URL ?? ""), "SUPABASE_URL is a Supabase project URL", "https://<project-ref>.supabase.co");
check(Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY), "SUPABASE_SERVICE_ROLE_KEY is set", "Project Settings → API keys");
check(/^https?:\/\//.test(process.env.VE_APP_ORIGIN ?? ""), "VE_APP_ORIGIN is set", "The address people open, e.g. http://localhost:4500");
const stripe = process.env.STRIPE_SECRET_KEY;
check(!stripe || stripe.startsWith("sk_test_"), "Stripe key is test mode (or not set)", "Only sk_test_ keys are allowed in this build");
if (process.env.VE_EMAIL_MODE === "resend") {
  check(Boolean(process.env.RESEND_API_KEY && process.env.VE_EMAIL_FROM), "Resend key and sender are set", "RESEND_API_KEY and VE_EMAIL_FROM");
} else {
  check(env === "development", "Email goes to the development mailbox", "Staging and production must send through Resend (VE_EMAIL_MODE=resend)");
}

// ---------- Database ----------
let client;
try {
  client = await connect();
  pass("Database connection works");
} catch (e) {
  failed("Database connection works", e.message);
}

if (client) {
  try {
    await checkMarker(client, env);
    pass(`Database is marked "${env}"`);
  } catch {
    /* checkMarker exits with its own message */
  }
  const q = async (sql, params) => (await client.query(sql, params)).rows;

  const role = (await q("select current_user as r, (select rolbypassrls or rolsuper from pg_roles where rolname = current_user) as b"))[0];
  check(role.b, `Server role "${role.r}" can do bookkeeping (bypasses RLS)`, "Connect as postgres; family data still goes through the authenticated role");

  const applied = new Map((await q("select version, checksum from ve_ops.schema_migrations")).map((r) => [r.version, r.checksum]));
  const files = migrationFiles();
  const pending = files.filter((f) => !applied.has(f.version)).map((f) => f.version);
  const edited = files.filter((f) => applied.has(f.version) && applied.get(f.version) !== f.checksum).map((f) => f.version);
  check(!pending.length, `All ${files.length} migrations applied`, `Pending: ${pending.join(", ")}`);
  check(!edited.length, "No applied migration has been edited", edited.join(", "));

  const noRls = await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                         where n.nspname = 'public' and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity)`);
  check(!noRls.length, "Every app table has row-level security switched on and forced", noRls.map((r) => r.relname).join(", "));

  const anonTables = await q("select count(*)::int n from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'");
  check(anonTables[0].n === 0, "Anonymous visitors can't read any app table", `${anonTables[0].n} grants to anon`);
  const anonFns = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                           where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`);
  check(!anonFns.length, "Anonymous visitors can't run any app function", anonFns.map((r) => r.proname).join(", "));
  const authOnPrivate = await q(`select count(*)::int n from information_schema.role_table_grants
                                 where grantee in ('anon', 'authenticated') and table_schema in ('ve_auth', 've_ops')`);
  check(authOnPrivate[0].n === 0, "Sign-in state and operations tables are server-only", `${authOnPrivate[0].n} grants`);

  const definers = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and p.prosecdef
                              and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
  check(!definers.length, "Every privileged function pins its search path", definers.map((r) => r.proname).join(", "));

  const bucket = (await q("select public, file_size_limit, allowed_mime_types from storage.buckets where id = $1", [process.env.SUPABASE_STORAGE_BUCKET ?? "family-files"]))[0];
  check(bucket && !bucket.public, "Family files bucket exists and is private", bucket ? "bucket is public!" : "run hosted:migrate");
  const policies = await q(`select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects'
                            and (coalesce(qual, '') ilike '%family-files%' or coalesce(with_check, '') ilike '%family-files%')`);
  check(!policies.length, "No storage policy opens the family files bucket", policies.map((r) => r.policyname).join(", "));

  const people = await q("select count(*)::int n from auth.users");
  const real = await q("select count(*)::int n from auth.users where email not like '%.invalid'");
  if (env !== "production") check(real[0].n === 0, "Only fictional (.invalid) accounts exist", `${real[0].n} other account(s); keep real people out until the privacy review is done`, "WARN");
  pass(`Accounts in Supabase Auth: ${people[0].n}`);
  // Directive 006: nothing fictional or unapproved may reach production.
  const r = (await q("select production_readiness() r"))[0]?.r;
  if (r) {
    if (env === "production") {
      check(Number(r.fictional_accounts) === 0, "No fictional (.invalid) accounts in production", `${r.fictional_accounts} found`);
      check(Number(r.sample_resources) + Number(r.sample_forms) === 0, "No sample content in production", `${r.sample_resources} resources, ${r.sample_forms} forms`);
      check(Number(r.unconfirmed_plans) === 0, "Membership plans approved by the founders", `${r.unconfirmed_plans} not confirmed`, "WARN");
      check(Number(r.owners) > 0, "At least one owner account", "Give Bianca's and Alex's accounts the owner role");
    } else {
      pass(`Sample items awaiting founder review: ${Number(r.sample_resources) + Number(r.sample_forms)}`);
    }
    check(Number(r.staff_without_mfa) === 0, "Every team member has two-step sign-in", `${r.staff_without_mfa} without`, env === "production" ? "FAIL" : "WARN");
  }
  await client.end();
}

// ---------- Supabase Auth and API settings ----------
const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
if (url && anonKey) {
  try {
    const s = await (await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } })).json();
    check(s.disable_signup === true, "Public sign-ups are off (accounts come from invitations only)", "Authentication → Sign In / Providers → turn off 'Allow new users to sign up'");
    check(s.external?.email === true, "Email sign-in is on", "Authentication → Sign In / Providers → Email");
    const open = Object.entries(s.external ?? {}).filter(([k, v]) => v && !["email"].includes(k)).map(([k]) => k);
    check(!open.length, "No other sign-in providers are switched on", open.join(", "), "WARN");
  } catch (e) {
    warn("Could read Supabase Auth settings", e.message);
  }
  try {
    const r = await fetch(`${url}/rest/v1/families?select=id&limit=1`, { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } });
    const body = r.ok ? await r.json() : null;
    check(!r.ok || (Array.isArray(body) && body.length === 0), "The public Data API returns no family rows", `HTTP ${r.status}`);
    if (r.ok) warn("The Data API is switched on", "The app doesn't use it. Turn it off: Project Settings → Data API → disable, or remove 'public' from exposed schemas");
  } catch (e) {
    warn("Could probe the Data API", e.message);
  }
} else {
  warn("Supabase Auth settings not checked", "Set SUPABASE_ANON_KEY (the publishable key) to include these checks; the app itself doesn't need it");
}

// ---------- Report ----------
const icon = { PASS: "✔", FAIL: "✖", WARN: "!" };
for (const r of results) console.log(`${icon[r.status]} ${r.status.padEnd(4)} ${r.label}${r.detail && r.status !== "PASS" ? `\n         ${r.detail}` : ""}`);
const fails = results.filter((r) => r.status === "FAIL").length;
console.log(`\n${results.filter((r) => r.status === "PASS").length} passed, ${fails} failed, ${results.filter((r) => r.status === "WARN").length} warnings`);
process.exit(fails ? 1 : 0);
