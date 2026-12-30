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
import { mfaStatus, readSession, safeNext, type Session } from "./service";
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

/** Team access: owners only (Bianca and Alex). The database checks again with is_owner(). */
export async function requireOwner(next = "/admin/team"): Promise<Session> {
  const s = await requireStaff(next);
  if (s.staffRole !== "owner") notFound();
  return s;
}

/** Family portal: any signed-in non-staff adult. Staff use the admin portal. */
export async function requireFamilySession(next = "/portal"): Promise<Session> {
  const s = await requireSession(next);
  if (s.staffRole) redirect("/admin");
  if (s.formerStaff) redirect("/sign-in/no-access");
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

type Who = Pick<Session, "staffRole" | "technical" | "formerStaff">;
const inAdmin = (path: string) => /^\/admin(?:[/?#]|$)/.test(path);

/** The portal a person's own permissions open. */
export function homeFor(s: Who) {
  if (s.formerStaff) return "/sign-in/no-access";
  if (!s.staffRole) return "/portal";
  return s.technical ? "/admin/technical" : "/admin";
}

/**
 * Where a person lands after signing in: the page they asked for if it is in
 * their own portal, otherwise that portal's home. This only picks a page;
 * every page still checks access itself.
 */
export function landingFor(s: Who, next: string | null | undefined) {
  const n = safeNext(next);
  if (!n || s.formerStaff || Boolean(s.staffRole) !== inAdmin(n) || n === "/admin") return homeFor(s);
  return n;
}

/** Remembers the requested page through the two-step screens. */
export const NEXT_COOKIE = "ve_next";
export async function rememberNext(next: string | null) {
  const jar = await cookies();
  if (next) jar.set(NEXT_COOKIE, next, { httpOnly: true, sameSite: "lax", secure: isProduction, path: "/", maxAge: 15 * 60 });
  else jar.delete(NEXT_COOKIE);
}
export async function takeNext(): Promise<string | null> {
  const jar = await cookies();
  const n = safeNext(jar.get(NEXT_COOKIE)?.value);
  jar.delete(NEXT_COOKIE);
  return n;
}
