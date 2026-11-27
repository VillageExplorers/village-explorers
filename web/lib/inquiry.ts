import { hmac } from "@/lib/auth/crypto";
import { authSecret } from "@/lib/server/env";

/** Issued when the inquiry page renders; proves the form was open for a few seconds. */
export function inquiryStamp(): string {
  const t = Date.now().toString();
  return `${t}.${hmac(authSecret(), `inquiry:${t}`)}`;
}
