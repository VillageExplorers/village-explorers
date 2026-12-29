/*
  Server configuration. Secrets come from the environment and are never
  committed. In local development a random secret is generated once into
  .data/ (git-ignored) so the app runs with no setup.
*/
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const isProduction = process.env.NODE_ENV === "production";
export const DATA_DIR = process.env.VE_DATA_DIR ?? join(process.cwd(), ".data");

let secret: Buffer | undefined;

/** Key for code hashes, signed file links and MFA secret encryption. */
export function authSecret(): Buffer {
  if (secret) return secret;
  const fromEnv = process.env.VE_AUTH_SECRET;
  if (fromEnv) {
    if (fromEnv.length < 32) throw new Error("VE_AUTH_SECRET must be at least 32 characters.");
    secret = Buffer.from(fromEnv);
    return secret;
  }
  if (isProduction || process.env.DATABASE_URL) throw new Error("VE_AUTH_SECRET is required outside local development.");
  mkdirSync(DATA_DIR, { recursive: true });
  const file = join(DATA_DIR, "dev-auth-secret");
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  secret = Buffer.from(readFileSync(file, "utf8").trim());
  return secret;
}

/** Stripe is test mode only in this build. A live key stops the server. */
export function assertStripeTestMode(): void {
  const key = process.env.STRIPE_SECRET_KEY;
  if (key && !key.startsWith("sk_test_")) throw new Error("Only Stripe test-mode keys are allowed in this build.");
}

/** The private forwarded address when the preview runs in a GitHub Codespace (.devcontainer/). */
export function codespaceHost(): string | null {
  const { CODESPACE_NAME: name, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: domain } = process.env;
  return !isProduction && name && domain ? `${name}-4500.${domain}` : null;
}

export function appOrigin(): string {
  return process.env.VE_APP_ORIGIN ?? (codespaceHost() ? `https://${codespaceHost()}` : "http://localhost:4500");
}

export type Environment = "local" | "development" | "staging" | "production";

/**
 * Which environment this server is. "local" means PGlite on this machine.
 * Anything hosted must say so explicitly with VE_ENVIRONMENT, and test or
 * seeding tools refuse to touch "production".
 */
export function environment(): Environment {
  if (!process.env.DATABASE_URL) return "local";
  const e = process.env.VE_ENVIRONMENT;
  if (e === "development" || e === "staging" || e === "production") return e;
  throw new Error("DATABASE_URL is set, so VE_ENVIRONMENT must be development, staging or production.");
}

/** Supabase project settings. Only the server reads these; nothing is sent to the browser. */
export function supabaseConfig(): { url: string; serviceRoleKey: string; storageBucket: string } | null {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) {
    throw new Error("SUPABASE_URL must look like https://<project-ref>.supabase.co");
  }
  return { url, serviceRoleKey, storageBucket: process.env.SUPABASE_STORAGE_BUCKET ?? "family-files" };
}

/** Hosted environments use Supabase Auth and Storage; the local build uses the in-process stand-ins. */
export function requireSupabase() {
  const c = supabaseConfig();
  if (!c) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required when DATABASE_URL is set.");
  return c;
}

/**
 * Development mailbox (/dev/mail): only for a server running in development
 * mode on someone's own machine. A deployed build never shows it, whatever
 * VE_ENVIRONMENT says, because anyone who could open it could read sign-in codes.
 */
export function devMailboxEnabled(): boolean {
  if (process.env.VE_EMAIL_MODE === "resend") return false;
  const env = process.env.DATABASE_URL ? process.env.VE_ENVIRONMENT : "local";
  return !isProduction && (env === "local" || env === "development");
}
