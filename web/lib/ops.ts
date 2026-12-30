/*
  Plain-language pieces for the founders' operations page: health checks
  that need no code knowledge to read, and audit entries turned into
  sentences. No children's records or answers are ever shown here.
*/
import type { Queryable } from "@/lib/db/withUser";
import { environment, devMailboxEnabled, supabaseConfig } from "@/lib/server/env";

export type Check = { level: "ok" | "warn" | "bad"; label: string; detail?: string };

/** Settings-level checks. The database-level ones come from ops_health(). */
export function settingsChecks(): Check[] {
  let env: string;
  try {
    env = environment();
  } catch (e) {
    return [{ level: "bad", label: "Environment is not named", detail: (e as Error).message }];
  }
  const where = env === "local" ? "this computer (local test database)" : `the ${env} Supabase project`;
  const out: Check[] = [{ level: "ok", label: `Running on ${where}` }];
  if (env !== "local") {
    out.push(supabaseConfig()
      ? { level: "ok", label: "Supabase sign-in and file storage are connected" }
      : { level: "bad", label: "Supabase keys are missing", detail: "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY" });
  }
  const resend = process.env.VE_EMAIL_MODE === "resend";
  out.push(resend
    ? { level: "ok", label: "Email is sent through Resend" }
    : devMailboxEnabled()
      ? { level: "warn", label: "Email goes to the test mailbox, not to real inboxes", detail: "Expected while only fictional accounts exist" }
      : { level: "bad", label: "Email is not configured", detail: "Set VE_EMAIL_MODE=resend with a Resend key" });
  const stripe = process.env.STRIPE_SECRET_KEY;
  out.push(!stripe
    ? { level: "warn", label: "Payments are not connected", detail: "Stripe test mode comes next; memberships are set by hand" }
    : stripe.startsWith("sk_test_")
      ? { level: "ok", label: "Payments are in Stripe test mode (no real charges)" }
      : { level: "bad", label: "A live Stripe key is configured", detail: "This build refuses live payments" });
  out.push(process.env.VE_AUTH_SECRET
    ? { level: "ok", label: "Sign-in secret is set from the environment" }
    : env === "local"
      ? { level: "warn", label: "Using a development sign-in secret", detail: "Fine on this computer; hosted environments must set VE_AUTH_SECRET" }
      : { level: "bad", label: "Sign-in secret is missing" });
  return out;
}

export type Health = {
  database_time: string; tables_without_rls: string[]; anon_table_grants: number; anon_function_grants: number;
  migrations: string[] | null; last_audit_at: string | null; unsent_dev_emails: number;
};

export function databaseChecks(h: Health, latencyMs: number): Check[] {
  return [
    { level: latencyMs < 500 ? "ok" : "warn", label: `Database answered in ${latencyMs} ms` },
    h.tables_without_rls.length
      ? { level: "bad", label: "Some tables are missing access rules", detail: h.tables_without_rls.join(", ") }
      : { level: "ok", label: "Every table has per-person access rules switched on" },
    Number(h.anon_table_grants) + Number(h.anon_function_grants) === 0
      ? { level: "ok", label: "Visitors who aren't signed in can't reach any data" }
      : { level: "bad", label: "Signed-out visitors have database access", detail: `${h.anon_table_grants} table and ${h.anon_function_grants} function grants` },
    h.migrations
      ? { level: "ok", label: `${h.migrations.length} database updates applied`, detail: h.migrations.at(-1) ?? "" }
      : { level: "ok", label: "Database built from the current migrations at start-up (local)" },
  ];
}

export type AuditRow = { id: string; at: string; actor: string | null; action: string; entity: string; family: string | null; staff_actor: boolean };

const THING: Record<string, string> = {
  family_members: "a family member", children: "a child's record", child_caregivers: "a caregiver's access",
  child_guardians: "a guardian's access", child_support_needs: "support needs", invitations: "an invitation",
  documents: "a document", consent_records: "a consent choice", family_memberships: "a membership",
  weekly_plans: "a weekly plan", staff_members: "a team account", staff_assignments: "a team assignment",
  learning_profiles: "a My Explorer profile", resource_adaptations: "a lesson version", form_templates: "a form",
  form_request: "a form", form_requests: "a form", message_threads: "a conversation", inquiries: "an inquiry",
  operating_costs: "an operating cost", mfa: "two-step sign-in", family: "a family",
};
const VERB: Record<string, string> = {
  insert: "added", update: "changed", delete: "removed", send: "sent", submit: "submitted", accepted: "accepted",
  returned: "returned", cancelled: "cancelled", cancel: "stopped the renewal of", resume: "turned back on", billing: "recorded a test payment on", download: "downloaded", convert: "turned into a family account",
  reset: "reset", recover: "used a recovery code for", purge: "permanently deleted", approve: "approved", enroll: "completed enrollment for",
};

/** "Test Admin changed a caregiver's access (Fernhollow family)". Details are never shown. */
export function describe(a: AuditRow): string {
  const who = a.actor ?? (a.entity === "inquiries" && a.action === "insert" ? "The website" : "The system");
  const thing = THING[a.entity] ?? a.entity.replace(/_/g, " ");
  if (a.entity === "inquiries" && a.action === "insert") return "The website received a new family inquiry";
  if (a.action === "recover") return `${who} used a recovery code and must set up two-step sign-in again`;
  return `${who} ${VERB[a.action] ?? a.action} ${thing}${a.family ? ` (${a.family})` : ""}`;
}

export async function recentAudit(q: Queryable, limit = 40, { peopleOnly = false } = {}): Promise<AuditRow[]> {
  return (
    await q.query<AuditRow>(
      `select a.id::text, a.at::text, p.display_name actor, a.action, a.entity, f.name family,
              exists (select 1 from staff_members s where s.user_id = a.actor_id) staff_actor
       from audit_log a left join profiles p on p.id = a.actor_id left join families f on f.id = a.family_id
       where not $2::boolean or p.id is not null
       order by a.at desc, a.id desc limit $1`, [limit, peopleOnly])
  ).rows;
}

export const dollars = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;
