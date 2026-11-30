/*
  Stripe test-mode preparation: signature checks, live-mode refusal and the
  event mapping. No network, no database. Run: npm run test:db
*/
import { test } from "node:test";
import assert from "node:assert/strict";
import { mapStripeEvent, signStripePayload, stripeConfig, verifyStripeSignature } from "../../lib/billing.ts";

const SECRET = "whsec_fictional_test_secret";
const FAM = "00000000-0000-4000-8000-0000000000f1";
const evt = (type: string, object: Record<string, unknown>, livemode = false) =>
  ({ id: `evt_${type}`, type, livemode, data: { object } });

test("billing: webhook signatures are checked, and stale ones refused", () => {
  const body = JSON.stringify(evt("invoice.paid", { metadata: { family_id: FAM } }));
  const now = 1_800_000_000;
  const header = signStripePayload(body, SECRET, now);
  assert.equal(verifyStripeSignature(body, header, SECRET, now), true);
  assert.equal(verifyStripeSignature(body + " ", header, SECRET, now), false, "a changed body fails");
  assert.equal(verifyStripeSignature(body, header, "whsec_other", now), false, "the wrong secret fails");
  assert.equal(verifyStripeSignature(body, header, SECRET, now + 301), false, "older than 5 minutes is a replay");
  assert.equal(verifyStripeSignature(body, null, SECRET, now), false);
  assert.equal(verifyStripeSignature(body, "t=abc,v1=zz", SECRET, now), false);
});

test("billing: only test-mode keys and events are accepted", () => {
  assert.throws(() => stripeConfig({ STRIPE_SECRET_KEY: "sk_live_x" } as unknown as NodeJS.ProcessEnv), /test-mode/);
  assert.doesNotThrow(() => stripeConfig({ STRIPE_SECRET_KEY: "sk_test_x" } as unknown as NodeJS.ProcessEnv));
  assert.deepEqual(mapStripeEvent(evt("invoice.paid", { metadata: { family_id: FAM } }, true)), { ignored: "live events are refused" });
});

test("billing: events map to one membership change; unknown ones are ignored", () => {
  assert.deepEqual(mapStripeEvent(evt("invoice.payment_failed", { amount_due: 2900, metadata: { family_id: FAM, plan_code: "tier_29" } })),
    { family: FAM, eventId: "evt_invoice.payment_failed", kind: "payment_failed", plan: "tier_29", periodEnd: null, amountCents: 2900 });
  const paid = mapStripeEvent(evt("invoice.paid", { amount_paid: 900, current_period_end: 1_800_000_000, metadata: { family_id: FAM } }));
  assert.ok(!("ignored" in paid) && paid.kind === "payment_succeeded" && paid.periodEnd === new Date(1_800_000_000_000).toISOString());
  assert.equal((mapStripeEvent(evt("customer.subscription.deleted", { metadata: { family_id: FAM } })) as { kind: string }).kind, "canceled");
  assert.ok("ignored" in mapStripeEvent(evt("charge.refunded", { metadata: { family_id: FAM } })));
  assert.ok("ignored" in mapStripeEvent(evt("invoice.paid", { metadata: { family_id: "not-a-uuid" } })), "no family, nothing applied");
  assert.equal((mapStripeEvent(evt("invoice.paid", { metadata: { family_id: FAM, plan_code: "tier_1000" } })) as { plan: string | null }).plan, null);
});
