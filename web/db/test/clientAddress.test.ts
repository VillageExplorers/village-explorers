/* Which client address rate limits may trust. Run: npm run test:db */
import { test } from "node:test";
import assert from "node:assert/strict";
import { clientAddress } from "../../lib/server/clientAddress.ts";

const h = (o: Record<string, string>) => ({ get: (k: string) => o[k.toLowerCase()] ?? null });

test("client address: nothing is trusted unless a proxy is configured", () => {
  assert.equal(clientAddress(h({ "x-forwarded-for": "1.2.3.4", "x-real-ip": "1.2.3.4" }), "none"), "direct");
  assert.equal(clientAddress(h({ "x-forwarded-for": "1.2.3.4" }), "something-else"), "direct");
});

test("client address: Vercel's X-Real-IP is used; a forged X-Forwarded-For is ignored", () => {
  assert.equal(clientAddress(h({ "x-forwarded-for": "9.9.9.9", "x-real-ip": "203.0.113.7" }), "vercel"), "203.0.113.7");
  assert.equal(clientAddress(h({ "x-real-ip": "not an address" }), "vercel"), "direct");
});

test("client address: with our own proxies, count from the right so a client can't prepend a fake", () => {
  const fwd = { "x-forwarded-for": "6.6.6.6, 198.51.100.4, 10.0.0.2" };
  assert.equal(clientAddress(h(fwd), "hops:2"), "198.51.100.4");
  assert.equal(clientAddress(h(fwd), "hops:1"), "10.0.0.2");
  assert.equal(clientAddress(h({ "x-forwarded-for": "198.51.100.4" }), "hops:2"), "direct", "too few hops");
  assert.equal(clientAddress(h({ "x-forwarded-for": "<script>, 10.0.0.2" }), "hops:2"), "direct");
});
