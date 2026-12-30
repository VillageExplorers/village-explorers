import { hmac } from "@/lib/auth/crypto";
import { authSecret, isProduction } from "@/lib/server/env";

/**
 * May the public send a family inquiry? Always while developing. A deployed
 * site takes real people's details only once VE_INQUIRIES=open is set, which
 * waits for the privacy review.
 */
export const inquiriesOpen = () => !isProduction || process.env.VE_INQUIRIES === "open";

/** Issued when the inquiry page renders; proves the form was open for a few seconds. */
export function inquiryStamp(): string {
  const t = Date.now().toString();
  return `${t}.${hmac(authSecret(), `inquiry:${t}`)}`;
}

/** Inquiry statuses as the team reads them, in enrollment order. */
export const INQUIRY_STATUS: Record<string, string> = {
  new: "New", contacted: "Contacted", approved: "Approved", invited: "Account created", enrolled: "Enrolled", closed: "Closed",
};
