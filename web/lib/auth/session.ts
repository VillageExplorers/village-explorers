import { clientAddress } from "@/lib/server/clientAddress";
/*
  Request-level session helpers for server components and server actions.
  The proxy (proxy.ts) only checks that a cookie exists; every page and
  action below verifies the session again here, and the database checks
  permissions again on every query.
*/
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { mfaStatus, readSession, type Session } from "./service";
import type { SessionUser } from "@/lib/db/server";
import { isProduction } from "@/lib/server/env";

export const SESSION_COOKIE = "ve_session";
export const PENDING_EMAIL_COOKIE = "ve_pending_email";

export const currentSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? readSession(token) : null;
});

export const asSessionUser = (s: Session): SessionUser => ({ id: s.userId, aal: s.aal });

export async function requireSession(next: string): Promise<Session> {
  const s = await currentSession();
  if (!s) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  return s;
}

/** Staff pages: a staff account, signed in with the authenticator app (aal2). */
export async function requireStaff(next = "/admin"): Promise<Session> {
  const s = await requireSession(next);
  if (!s.staffRole) notFound();
  if (s.aal !== "aal2") {
    redirect((await mfaStatus(s.userId)) === "verified" ? "/sign-in/mfa" : "/sign-in/mfa/setup");
  }
  return s;
}

/** Family portal: any signed-in non-staff adult. Staff use the admin portal. */
export async function requireFamilySession(next = "/portal"): Promise<Session> {
  const s = await requireSession(next);
  if (s.staffRole) redirect("/admin");
  return s;
}

export async function setSessionCookie(token: string, maxAgeSeconds: number) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function requestMeta() {
  const h = await headers();
  // Only a proxy we control is trusted for the address (see lib/server/clientAddress.ts).
  const ip = clientAddress(h);
  return { ip, userAgent: h.get("user-agent") ?? "" };
}

/** Where a person lands after signing in. */
export function homeFor(s: Pick<Session, "staffRole">) {
  return s.staffRole ? "/admin" : "/portal";
}
