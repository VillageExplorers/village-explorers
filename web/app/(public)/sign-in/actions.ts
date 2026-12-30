"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  confirmMfaEnrollment, createSession, finishMfaEnrollment, mfaStatus, normalizeEmail, readSession, requestSignIn, revokeAllSessions,
  revokeSession, safeNext, startInvitedSignIn, useRecoveryCode, verifyCode, verifyLink, verifyMfa,
  type VerifyResult,
} from "@/lib/auth/service";
import {
  PENDING_EMAIL_COOKIE, SESSION_COOKIE, clearSessionCookie, currentSession, landingFor, rememberNext, requestMeta, setSessionCookie, takeNext,
} from "@/lib/auth/session";
import { asSessionUser } from "@/lib/auth/session";
import { asUser } from "@/lib/db/server";
import { isProduction } from "@/lib/server/env";

export type FormState = { error?: string; recoveryCodes?: string[] } | undefined;

const RATE = "Too many attempts. Please wait a few minutes and try again.";

async function rememberEmail(email: string) {
  (await cookies()).set(PENDING_EMAIL_COOKIE, normalizeEmail(email), {
    httpOnly: true, sameSite: "lax", secure: isProduction, path: "/", maxAge: 15 * 60,
  });
}

export async function requestCodeAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "");
  const { ip } = await requestMeta();
  const r = await requestSignIn(email, ip, safeNext(String(fd.get("next") ?? "")));
  if (!r.ok) return { error: r.reason === "rate_limited" ? RATE : "Please enter a valid email address." };
  await rememberEmail(email);
  redirect("/sign-in/code");
}

async function finishSignIn(r: VerifyResult): Promise<FormState> {
  if (!r.ok) return { error: r.reason === "rate_limited" ? RATE : "That code didn't work. Check it, or ask for a new one." };
  const meta = await requestMeta();
  const s = await createSession(r.userId, "aal1", meta);
  await setSessionCookie(s.token, s.maxAgeSeconds);
  (await cookies()).delete(PENDING_EMAIL_COOKIE);
  // Permissions come from the session just written, never from the form.
  const me = await readSession(s.token);
  if (!me) redirect("/sign-in");
  if (me.staffRole) {
    await rememberNext(r.next);
    redirect((await mfaStatus(r.userId)) === "verified" ? "/sign-in/mfa" : "/sign-in/mfa/setup");
  }
  redirect(landingFor(me, r.next));
}

export async function verifyCodeAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = (await cookies()).get(PENDING_EMAIL_COOKIE)?.value;
  if (!email) return { error: "Your sign-in request expired. Please start again." };
  const { ip } = await requestMeta();
  return finishSignIn(await verifyCode(email, String(fd.get("code") ?? "").replace(/\s/g, ""), ip));
}

export async function verifyLinkAction(_: FormState, fd: FormData): Promise<FormState> {
  const { ip } = await requestMeta();
  const r = await verifyLink(String(fd.get("token") ?? ""), ip);
  if (!r.ok) return { error: "This link has expired or was already used. Please request a new code." };
  return finishSignIn(r);
}

async function staffSession() {
  const s = await currentSession();
  if (!s || !s.staffRole) redirect("/sign-in");
  return s;
}

export async function verifyMfaAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await staffSession();
  const r = await verifyMfa(s, String(fd.get("code") ?? ""), await requestMeta());
  if (!r.ok) return { error: r.reason === "rate_limited" ? RATE : "That code didn't match. Use the newest code in your authenticator app." };
  await setSessionCookie(r.token, r.maxAgeSeconds);
  redirect(landingFor(s, await takeNext()));
}

export async function confirmMfaSetupAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await staffSession();
  const r = await confirmMfaEnrollment(s, String(fd.get("code") ?? ""), await requestMeta());
  if (!r.ok) return { error: r.reason === "rate_limited" ? RATE : "That code didn't match. Check the key was entered correctly and try the newest code." };
  // No cookie change here: the page must stay put so the codes can be shown.
  return { recoveryCodes: r.recoveryCodes };
}

export async function finishMfaSetupAction() {
  const s = await staffSession();
  const r = await finishMfaEnrollment(s, await requestMeta());
  if (!r.ok) redirect("/sign-in/mfa");
  await setSessionCookie(r.token, r.maxAgeSeconds);
  redirect(landingFor(s, await takeNext()));
}

export async function recoveryCodeAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await staffSession();
  const r = await useRecoveryCode(s, String(fd.get("code") ?? ""), await requestMeta());
  if (!r.ok) return { error: r.reason === "rate_limited" ? RATE : "That recovery code isn't valid or was already used." };
  await setSessionCookie(r.token, r.maxAgeSeconds);
  redirect("/sign-in/mfa/setup");
}

export async function signOutAction() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await revokeSession(token);
  await clearSessionCookie();
  redirect("/sign-in?signed_out=1");
}

export async function signOutEverywhereAction() {
  const s = await currentSession();
  if (s) await revokeAllSessions(s.userId);
  await clearSessionCookie();
  redirect("/sign-in?signed_out=all");
}

// ---------- Invitations ----------
export async function startInviteAction(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("token") ?? "");
  const { ip } = await requestMeta();
  const r = await startInvitedSignIn(token, ip);
  if (!r.ok || !r.email) return { error: r.ok ? "This invitation is no longer valid." : r.reason === "rate_limited" ? RATE : "This invitation is no longer valid." };
  await rememberEmail(r.email);
  redirect("/sign-in/code");
}

export async function acceptInviteAction(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("token") ?? "");
  const name = String(fd.get("display_name") ?? "").trim().slice(0, 80);
  const s = await currentSession();
  if (!s) redirect(`/invite/${token}`);
  if (name.length < 2) return { error: "Please tell us what to call you." };
  try {
    await asUser(asSessionUser(s), async (q) => {
      await q.query("select accept_invitation($1)", [token]);
      await q.query("update profiles set display_name = $2 where id = $1", [s.userId, name]);
    });
  } catch {
    return { error: "This invitation can't be accepted. It may have expired, been used, or been sent to a different email." };
  }
  redirect("/portal?welcome=1");
}
