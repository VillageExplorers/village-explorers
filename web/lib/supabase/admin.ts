/*
  Server-only Supabase client with the service role key.

  Used for exactly three jobs: Supabase Auth (create invited accounts, issue
  and verify one-time codes), private Storage (upload, delete, 60-second
  signed links) and the hosted health check. It is never used to read family
  records; those go through asUser() and row-level security.

  The service role key must never reach the browser: this module imports
  "server-only" semantics by living under lib/ and being imported only from
  server code, and the key has no NEXT_PUBLIC_ prefix.
*/
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSupabase } from "@/lib/server/env";

const g = globalThis as unknown as { __veSupabase?: SupabaseClient };

export function supabaseAdmin(): SupabaseClient {
  if (typeof window !== "undefined") throw new Error("supabaseAdmin is server-only");
  if (g.__veSupabase) return g.__veSupabase;
  const { url, serviceRoleKey } = requireSupabase();
  g.__veSupabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { "x-application-name": "village-explorers" } },
  });
  return g.__veSupabase;
}

/**
 * Ask Supabase Auth for a one-time code and link for an existing account,
 * without Supabase sending an email. The app sends its own email (Resend, or
 * the development mailbox) so the wording, rate limits and audit stay ours.
 */
export async function issueSupabaseOtp(email: string): Promise<{ code: string; tokenHash: string } | null> {
  const { data, error } = await supabaseAdmin().auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data?.properties?.email_otp || !data.properties.hashed_token) return null;
  if (!/^\d{6}$/.test(data.properties.email_otp)) console.error("Supabase email codes must be 6 digits long: Authentication → Sign In / Providers → Email.");
  return { code: data.properties.email_otp, tokenHash: data.properties.hashed_token };
}

/**
 * Check a code (or link) with Supabase Auth. A correct code marks the email
 * verified and is used up. Supabase also starts a session of its own; the
 * app doesn't use it (its sessions are app-owned so revocation is immediate),
 * so it is signed out straight away.
 */
export async function verifySupabaseOtp(
  input: { email: string; code: string } | { tokenHash: string },
): Promise<{ userId: string } | null> {
  // A client of its own: a successful check leaves that person's session in the
  // client's memory, and the shared one must keep acting as the server.
  const { url, serviceRoleKey } = requireSupabase();
  const auth = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }).auth;
  const { data, error } =
    "tokenHash" in input
      ? await auth.verifyOtp({ token_hash: input.tokenHash, type: "magiclink" })
      : await auth.verifyOtp({ email: input.email, token: input.code, type: "email" });
  if (error || !data?.user) return null;
  if (data.session?.access_token) await auth.admin.signOut(data.session.access_token, "local").catch(() => {});
  return { userId: data.user.id };
}

/** Create an account for an invited email (unverified until they enter a code). */
export async function createSupabaseUser(email: string): Promise<string> {
  const { data, error } = await supabaseAdmin().auth.admin.createUser({ email, email_confirm: false });
  if (error || !data.user) throw new Error(`Could not create the invited account (${error?.message ?? "no user"}).`);
  return data.user.id;
}

/** Remove accounts a family purge left with no links (purge_family returns their ids). */
export async function deleteSupabaseUser(userId: string): Promise<void> {
  const { error } = await supabaseAdmin().auth.admin.deleteUser(userId);
  if (error) throw new Error(`Could not delete account ${userId}: ${error.message}`);
}
