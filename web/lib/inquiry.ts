import { hmac } from "@/lib/auth/crypto";
import { authSecret } from "@/lib/server/env";

/** Issued when the inquiry page renders; proves the form was open for a few seconds. */
export function inquiryStamp(): string {
  const t = Date.now().toString();
  return `${t}.${hmac(authSecret(), `inquiry:${t}`)}`;
}

/** Inquiry statuses as the team reads them, in enrollment order. */
export const INQUIRY_STATUS: Record<string, string> = {
  new: "New", contacted: "Contacted", approved: "Approved", invited: "Account created", enrolled: "Enrolled", closed: "Closed",
};
