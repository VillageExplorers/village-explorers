/*
  Which address a request came from, for rate limits only (never for access).

  A client can put anything in X-Forwarded-For. Only the part added by a proxy
  we control can be trusted, so the setting VE_TRUSTED_PROXY says what sits in
  front of the app:

    unset / "none"  Nothing trusted. Every request counts as "direct". Correct
                    for local development; rate limits then apply per email
                    and globally, not per address.
    "vercel"        Vercel overwrites X-Forwarded-For and X-Real-IP with the
                    connecting address, so X-Real-IP is used.
    "hops:N"        N proxies we run append to X-Forwarded-For; the address N
                    from the right is the one the outermost of them saw.

  Anything malformed falls back to "direct", which is safe: it can only make
  a limit stricter, never let a spoofed address dodge it.
*/
type HeaderGetter = { get(name: string): string | null };

const IPV4 = /^(\d{1,3})(\.\d{1,3}){3}$/;
const IPV6 = /^[0-9a-f:]{2,39}$/i;
const valid = (s: string | undefined | null) => !!s && (IPV4.test(s) || IPV6.test(s)) ? s : null;

export function clientAddress(h: HeaderGetter, trusted = process.env.VE_TRUSTED_PROXY ?? "none"): string {
  if (trusted === "vercel") return valid(h.get("x-real-ip")?.trim()) ?? "direct";
  const m = /^hops:(\d)$/.exec(trusted);
  if (m) {
    const hops = Number(m[1]);
    const chain = (h.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (hops < 1 || chain.length < hops) return "direct";
    return valid(chain[chain.length - hops]) ?? "direct";
  }
  return "direct";
}
