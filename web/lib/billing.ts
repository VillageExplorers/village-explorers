/*
  Stripe test-mode preparation. No Stripe SDK: the webhook signature is an
  HMAC-SHA256 that is simple to verify, and fewer dependencies is the rule.

  Live payments are NOT enabled. This module refuses live keys, refuses live
  events (livemode: true), and the database refuses them again
  (apply_billing_event). Prices are provisional until Bianca and Alex approve.
*/
import { createHmac, timingSafeEqual } from "node:crypto";

export const PROVISIONAL_PRICES: Record<string, { label: string; cents: number; includes: string }> = {
  tier_9: { label: "$9 a month", cents: 900, includes: "Communication and documentation" },
  tier_29: { label: "$29 a month", cents: 2900, includes: "Age-based weekly activities and family resources" },
  tier_99: { label: "$99 a month to start", cents: 9900, includes: "Personalized planning for one child" },
};

/** From the original mockup's program disclaimer; shown with pricing, at signup and beside cancellation. */
export const NO_GUARANTEE =
  "Every child learns differently. Village Explorers offers activities and caregiver resources to support learning, but we can't guarantee that the program will work for every child or that it will lead to specific results. That's why we offer a month-to-month membership. If the program isn't working for your family or your children, you can cancel at any time to stop future renewals.";

export const MEMBERSHIP_STATUS: Record<string, string> = {
  trialing: "Trial", active: "Active", past_due: "Payment overdue", canceled: "Ended",
};

export type StripeConfig = { secretKey: string | null; webhookSecret: string | null };

export function stripeConfig(env: NodeJS.ProcessEnv = process.env): StripeConfig {
  const secretKey = env.STRIPE_SECRET_KEY || null;
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET || null;
  if (secretKey && !/^sk_test_/.test(secretKey) && !/^rk_test_/.test(secretKey)) {
    throw new Error("Only Stripe test-mode keys (sk_test_ or rk_test_) are allowed. Live payments are not enabled.");
  }
  return { secretKey, webhookSecret };
}

/**
 * Verify a Stripe-Signature header ("t=<unix>,v1=<hex>[,v1=...]") over the
 * raw body, within a tolerance window (default 5 minutes) to stop replays.
 */
export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.trim().split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !/^\d+$/.test(t) || !sigs.length) return false;
  if (Math.abs(nowSec - Number(t)) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest();
  return sigs.some((s) => {
    if (!/^[0-9a-f]{64}$/.test(s)) return false;
    const got = Buffer.from(s, "hex");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

/** Build a signature header (for tests and local test-mode tooling only). */
export function signStripePayload(rawBody: string, secret: string, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex")}`;
}

export type BillingEvent = {
  family: string; eventId: string; kind: string; plan: string | null; periodEnd: string | null; amountCents: number | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Turn a Stripe event into the one change the database knows how to apply.
 * The family id travels in metadata.family_id (set when the test checkout is
 * created); the plan in metadata.plan_code. Anything else is ignored.
 */
export function mapStripeEvent(evt: unknown): BillingEvent | { ignored: string } {
  const e = evt as { id?: string; type?: string; livemode?: boolean; data?: { object?: Record<string, unknown> } };
  if (!e || typeof e.id !== "string" || typeof e.type !== "string") return { ignored: "not an event" };
  if (e.livemode !== false) return { ignored: "live events are refused" };
  const o = (e.data?.object ?? {}) as Record<string, unknown> & { metadata?: Record<string, string> };
  const meta = (o.metadata ?? (o as { subscription_details?: { metadata?: Record<string, string> } }).subscription_details?.metadata ?? {}) as Record<string, string>;
  const family = meta.family_id;
  if (!family || !UUID.test(family)) return { ignored: "no family on the event" };
  const plan = /^tier_(9|29|99)$/.test(meta.plan_code ?? "") ? meta.plan_code : null;
  const periodEnd = typeof o.current_period_end === "number" ? new Date(o.current_period_end * 1000).toISOString() : null;
  const amount = typeof o.amount_paid === "number" ? o.amount_paid : typeof o.amount_due === "number" ? o.amount_due : null;
  const kind = ({
    "checkout.session.completed": "subscription_started",
    "invoice.paid": "payment_succeeded",
    "invoice.payment_failed": "payment_failed",
    "customer.subscription.deleted": "canceled",
  } as Record<string, string>)[e.type]
    ?? (e.type === "customer.subscription.updated" && plan ? "plan_changed" : null);
  if (!kind) return { ignored: `event type ${e.type} is not used` };
  return { family, eventId: e.id, kind, plan, periodEnd, amountCents: amount };
}

export const dollars = (cents: number | null | undefined) => (cents == null ? "" : `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`);
