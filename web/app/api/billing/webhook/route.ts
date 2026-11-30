import { NextResponse, type NextRequest } from "next/server";
import { serviceDb } from "@/lib/db/server";
import { mapStripeEvent, stripeConfig, verifyStripeSignature } from "@/lib/billing";

/*
  Stripe webhook, TEST MODE ONLY. Off unless STRIPE_WEBHOOK_SECRET is set.
  1. Verify the signature over the raw body (and its timestamp, against replays).
  2. Refuse live events (livemode must be false) and live keys.
  3. Apply through apply_billing_event(), which refuses live events again and
     ignores an event id it has already seen.
  Responds 200 to events it deliberately ignores so Stripe stops resending.
*/
export async function POST(req: NextRequest) {
  let cfg;
  try {
    cfg = stripeConfig();
  } catch {
    return NextResponse.json({ error: "billing is misconfigured" }, { status: 503 });
  }
  if (!cfg.webhookSecret) return NextResponse.json({ error: "billing is not enabled" }, { status: 404 });
  const raw = await req.text();
  if (raw.length > 256 * 1024) return NextResponse.json({ error: "too large" }, { status: 413 });
  if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"), cfg.webhookSecret)) {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }
  let evt: unknown;
  try {
    evt = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  const m = mapStripeEvent(evt);
  if ("ignored" in m) return NextResponse.json({ received: true, ignored: m.ignored });
  try {
    const q = await serviceDb();
    const r = await q.query<{ applied: boolean }>(
      "select apply_billing_event($1, $2, $3, $4, $5, $6, true) applied",
      [m.family, m.eventId, m.kind, m.plan, m.periodEnd, m.amountCents]);
    return NextResponse.json({ received: true, applied: r.rows[0]?.applied ?? false });
  } catch (e) {
    console.error("billing webhook", e);
    return NextResponse.json({ error: "could not apply" }, { status: 500 });
  }
}
