/*
  Create the first team accounts in a hosted project: Bianca and Alex as
  owners and, optionally, the technical administrator.

    VE_TEAM_OWNERS="Name <email>; Name <email>" VE_TEAM_TECHNICAL="Name <email>" \
      npm run hosted:team -- --confirm-first-owners

  - Runs once. It refuses when a real owner already exists: from then on,
    owners add people in the admin portal (Team access). It can't be used to
    slip an extra owner in later.
  - Sets no password (there are none). Each person proves their own email with
    a code, then must set up an authenticator before any admin page opens,
    within 7 days.
  - Prints names and access only, never an email address.
*/
import { checkMarker, confirmFlag, connect, fail, requireEnv, supabase, targetEnvironment } from "./common.mjs";

export function parsePeople(value, name) {
  return (value ?? "").split(/[;\n]/).map((s) => s.trim()).filter(Boolean).map((entry) => {
    const m = /^([^<>]{2,80}?)\s*<([^@\s<>]+@[^@\s<>]+\.[^@\s<>]+)>$/.exec(entry);
    if (!m) fail(`${name} must look like: Name <email>; Name <email>`);
    return { name: m[1].trim(), email: m[2].toLowerCase() };
  });
}

const env = targetEnvironment();
confirmFlag("--confirm-first-owners");
if (process.argv.includes("--if-provided") && !process.env.VE_TEAM_OWNERS) {
  console.log("VE_TEAM_OWNERS isn't set, so no team accounts were created. Add it and run first-owners when ready.");
  process.exit(0);
}
const people = [
  ...parsePeople(requireEnv("VE_TEAM_OWNERS", { hint: 'For example: "Name <email>; Name <email>"' }), "VE_TEAM_OWNERS").map((p) => ({ ...p, role: "owner", technical: false })),
  ...parsePeople(process.env.VE_TEAM_TECHNICAL, "VE_TEAM_TECHNICAL").map((p) => ({ ...p, role: "educator", technical: true })),
];
if (!people.length) fail("VE_TEAM_OWNERS is empty.");
if (new Set(people.map((p) => p.email)).size !== people.length) fail("Each person needs their own email address.");

const client = await connect();
try {
  await checkMarker(client, env);
  const REAL_OWNER = `select count(*)::int n from staff_members s join auth.users u on u.id = s.user_id
                      where s.role = 'owner' and u.email not like '%.invalid'`;
  if ((await client.query(REAL_OWNER)).rows[0].n) fail("This project already has an owner. Add people in the admin portal: Team access.");

  // Find or create the sign-in accounts (unverified until each person enters their own code).
  const rehearsal = process.env.VE_AUTH_REHEARSAL === "1" && /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL);
  for (const p of people) {
    p.id = (await client.query("select id from auth.users where lower(email) = $1", [p.email])).rows[0]?.id;
    if (p.id) continue;
    if (rehearsal) {
      p.id = (await client.query("insert into auth.users (email) values ($1) returning id", [p.email])).rows[0].id;
    } else {
      const { data, error } = await (await supabase()).auth.admin.createUser({ email: p.email, email_confirm: false });
      if (error || !data.user) fail(`Couldn't create the sign-in account for ${p.name}.`);
      p.id = data.user.id;
    }
  }

  await client.query("begin");
  try {
    await client.query("lock table staff_members in share row exclusive mode");
    if ((await client.query(REAL_OWNER)).rows[0].n) throw new Error("an owner was added meanwhile");
    for (const p of people) {
      const family = (await client.query("select exists (select 1 from family_members where user_id = $1) or exists (select 1 from child_caregivers where user_id = $1) x", [p.id])).rows[0].x;
      if (family) throw new Error(`${p.name}'s email belongs to a family account; use a separate work email`);
      await client.query("insert into profiles (id, display_name) values ($1, $2) on conflict (id) do update set display_name = excluded.display_name", [p.id, p.name]);
      await client.query("insert into staff_members (user_id, role, technical, claim_by) values ($1, $2, $3, now() + interval '7 days')", [p.id, p.role, p.technical]);
    }
    await client.query("commit");
  } catch (e) {
    await client.query("rollback");
    fail(`Nothing was changed: ${e.message}`);
  }
  for (const p of people) console.log(`✔ ${p.name}: ${p.technical ? "technical administrator" : p.role}`);
  console.log("\nEach person now signs in at /sign-in with their own email and sets up an authenticator app within 7 days.");
} finally {
  await client.end();
}
