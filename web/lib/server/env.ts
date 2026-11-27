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
  if (isProduction) throw new Error("VE_AUTH_SECRET is required outside local development.");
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

export function appOrigin(): string {
  return process.env.VE_APP_ORIGIN ?? "http://localhost:4500";
}
