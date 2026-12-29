/*
  Email sign-in service.

  The same code runs locally and hosted. What differs is who holds the
  identities and checks the one-time codes:

  - Locally, auth.users is the stand-in table from db/local/0000 and this
    module issues and checks codes itself.
  - Hosted (DATABASE_URL set), Supabase Auth owns auth.users: invited accounts
    are created through its admin API, codes and links are issued by
    Supabase (generateLink) and checked by Supabase (verifyOtp), which also
    marks the email verified. The app still sends the email itself.

  Either way the app owns sessions, MFA, recovery codes and rate limits in
  the ve_auth schema (db/migrations/0004), so revocation is immediate and
  staff idle limits are enforced on every request. Behaviour:

  - Sign-in is passwordless: a 6-digit code and a one-time link, both valid
    for 10 minutes, both single use. Proving the code verifies the email.
  - Nothing reveals whether an email has an account.
  - Rate limits per email, per IP, per code and per MFA challenge.
  - Sessions are random tokens; only their SHA-256 hash is stored. Staff
    sessions are short and must reach aal2 (authenticator app) before any
    staff query sees family records.
*/
import type { Queryable } from "@/lib/db/withUser";
import type { Assurance } from "@/lib/db/withUser";
import { serviceDb } from "@/lib/db/server";
import { sendEmail } from "@/lib/email";
import { appOrigin, authSecret, devMailboxEnabled } from "@/lib/server/env";
import { isHosted } from "@/lib/db/server";
import { createSupabaseUser, issueSupabaseOtp, verifySupabaseOtp } from "@/lib/supabase/admin";
import {
  decrypt, encrypt, hmac, newTotpSecret, randomToken, safeEqual, sha256, sixDigitCode, verifyTotp,
} from "./crypto";

const CODE_TTL_MIN = 10;
const MAX_CODE_ATTEMPTS = 5;
const FAMILY_SESSION_DAYS = 30;
const FAMILY_IDLE_DAYS = 14;
const STAFF_SESSION_HOURS = 12;
const STAFF_IDLE_HOURS = 2;

/** [max events, window in seconds] */
const LIMITS = {
  codeRequestPerEmail: [3, 10 * 60],
  codeRequestPerIp: [20, 60 * 60],
  verifyPerEmail: [10, 60 * 60],
  verifyPerIp: [40, 60 * 60],
  mfaPerUser: [6, 15 * 60],
} as const;

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const normalizeEmail = (e: string) => e.trim().toLowerCase();

/** Accept only same-site relative paths after sign-in. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  return next;
}

async function allow(q: Queryable, bucket: string, key: string, [limit, windowSec]: readonly [number, number]) {
  const { rows } = await q.query<{ n: number }>(
    "select count(*)::int n from ve_auth.rate_events where bucket = $1 and key = $2 and at > now() - make_interval(secs => $3)",
    [bucket, key, windowSec],
  );
  if (rows[0].n >= limit) return false;
  await q.query("insert into ve_auth.rate_events (bucket, key) values ($1, $2)", [bucket, key]);
  return true;
}

const codeHash = (email: string, code: string) => hmac(authSecret(), `otp:${email}:${code}`);

export type RequestResult = { ok: true } | { ok: false; reason: "invalid_email" | "rate_limited" };

/** Send a sign-in code and link. Always looks the same whether or not the email has an account. */
export async function requestSignIn(rawEmail: string, ip: string, next: string | null): Promise<RequestResult> {
  const email = normalizeEmail(rawEmail);
  if (!EMAIL_RE.test(email) || email.length > 254) return { ok: false, reason: "invalid_email" };
  const q = await serviceDb();
  if (ip !== "direct" && !(await allow(q, "code_ip", ip, LIMITS.codeRequestPerIp))) return { ok: false, reason: "rate_limited" };
  if (!(await allow(q, "code_email", email, LIMITS.codeRequestPerEmail))) return { ok: false, reason: "rate_limited" };

  const user = (await q.query<{ id: string }>("select id from auth.users where lower(email) = $1", [email])).rows[0];
  if (!user) return { ok: true }; // no account: send nothing, say the same thing

  await q.query("update ve_auth.otp_requests set used_at = now() where email = $1 and used_at is null", [email]);
  let code = sixDigitCode();
  let link = randomToken();
  if (isHosted()) {
    // Supabase issues the code; the link carries Supabase's hashed token.
    const issued = await issueSupabaseOtp(email);
    if (!issued) return { ok: true }; // same answer as "no account"; the failure is in Supabase's logs
    code = issued.code;
    link = issued.tokenHash;
  }
  await q.query(
    `insert into ve_auth.otp_requests (email, code_hash, link_hash, next_path, expires_at, ip)
     values ($1, $2, $3, $4, now() + make_interval(mins => $5), $6)`,
    [email, codeHash(email, code), sha256(link), safeNext(next), CODE_TTL_MIN, ip],
  );
  try {
    await sendEmail(q, {
      to: email,
      subject: `Your Village Explorers sign-in code: ${code}`,
      body: [
        `Your sign-in code is ${code}.`,
        "",
        `Or open this link on this device to continue: ${appOrigin()}/sign-in/link?t=${link}`,
        "",
        `The code and link work once and expire in ${CODE_TTL_MIN} minutes.`,
        "If you didn't ask to sign in, you can ignore this email.",
      ].join("\n"),
    });
  } catch (e) {
    // An error page here would reveal that the account exists.
    console.error("Sign-in email was not sent:", e instanceof Error ? e.message : e);
  }
  return { ok: true };
}

export type VerifyResult = { ok: true; userId: string; next: string | null } | { ok: false; reason: "invalid" | "rate_limited" };

async function completeOtp(
  q: Queryable, otpId: string, email: string, next: string | null,
  proof: { code: string } | { tokenHash: string },
): Promise<VerifyResult> {
  await q.query("update ve_auth.otp_requests set used_at = now() where id = $1", [otpId]);
  if (isHosted()) {
    // Supabase checks the code too, marks the email verified and uses the code up.
    const ok = await verifySupabaseOtp("tokenHash" in proof ? proof : { email, code: proof.code });
    if (!ok) return { ok: false, reason: "invalid" };
    return { ok: true, userId: ok.userId, next };
  }
  const { rows } = await q.query<{ id: string }>(
    `update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()), last_sign_in_at = now()
     where lower(email) = $1 returning id`,
    [email],
  );
  if (!rows[0]) return { ok: false, reason: "invalid" };
  return { ok: true, userId: rows[0].id, next };
}

export async function verifyCode(rawEmail: string, code: string, ip: string): Promise<VerifyResult> {
  const email = normalizeEmail(rawEmail);
  const q = await serviceDb();
  if (ip !== "direct" && !(await allow(q, "verify_ip", ip, LIMITS.verifyPerIp))) return { ok: false, reason: "rate_limited" };
  if (!(await allow(q, "verify_email", email, LIMITS.verifyPerEmail))) return { ok: false, reason: "rate_limited" };
  const otp = (
    await q.query<{ id: string; code_hash: string; attempts: number; next_path: string | null }>(
      `select id, code_hash, attempts, next_path from ve_auth.otp_requests
       where email = $1 and used_at is null and expires_at > now() order by created_at desc limit 1`,
      [email],
    )
  ).rows[0];
  if (!otp || !/^\d{6}$/.test(code)) return { ok: false, reason: "invalid" };
  if (otp.attempts >= MAX_CODE_ATTEMPTS) {
    await q.query("update ve_auth.otp_requests set used_at = now() where id = $1", [otp.id]);
    return { ok: false, reason: "invalid" };
  }
  if (!safeEqual(codeHash(email, code), otp.code_hash)) {
    await q.query("update ve_auth.otp_requests set attempts = attempts + 1 where id = $1", [otp.id]);
    return { ok: false, reason: "invalid" };
  }
  return completeOtp(q, otp.id, email, otp.next_path, { code });
}

export async function verifyLink(linkToken: string, ip: string): Promise<VerifyResult> {
  const q = await serviceDb();
  if (ip !== "direct" && !(await allow(q, "verify_ip", ip, LIMITS.verifyPerIp))) return { ok: false, reason: "rate_limited" };
  const otp = (
    await q.query<{ id: string; email: string; next_path: string | null }>(
      "select id, email, next_path from ve_auth.otp_requests where link_hash = $1 and used_at is null and expires_at > now()",
      [sha256(linkToken)],
    )
  ).rows[0];
  if (!otp) return { ok: false, reason: "invalid" };
  return completeOtp(q, otp.id, otp.email, otp.next_path, { tokenHash: linkToken });
}

// ---------- Sessions ----------
export type Session = {
  sessionId: string;
  userId: string;
  email: string;
  aal: Assurance;
  displayName: string | null;
  staffRole: "owner" | "admin" | "educator" | null;
  /** Technical administration only: platform health and support requests. */
  technical: boolean;
  /** Was on the team, isn't now, and has no family or caregiver link: there is no portal for them. */
  formerStaff: boolean;
};

async function staffRole(q: Queryable, userId: string) {
  return (await q.query<{ role: Session["staffRole"] }>("select role from staff_members where user_id = $1 and active", [userId])).rows[0]?.role ?? null;
}

export async function createSession(userId: string, aal: Assurance, meta: { ip: string; userAgent: string }) {
  const q = await serviceDb();
  // A team account nobody claimed in time closes itself (db/migrations/0009).
  await q.query("update staff_members set active = false, claim_by = null where user_id = $1 and active and claim_by < now()", [userId]);
  const staff = await staffRole(q, userId);
  const token = randomToken();
  const ttl = staff ? `${STAFF_SESSION_HOURS} hours` : `${FAMILY_SESSION_DAYS} days`;
  await q.query(
    `insert into ve_auth.sessions (user_id, token_hash, aal, expires_at, ip, user_agent)
     values ($1, $2, $3, now() + $4::interval, $5, $6)`,
    [userId, sha256(token), aal, ttl, meta.ip, meta.userAgent.slice(0, 300)],
  );
  return { token, maxAgeSeconds: staff ? STAFF_SESSION_HOURS * 3600 : FAMILY_SESSION_DAYS * 86400 };
}

export async function readSession(token: string): Promise<Session | null> {
  if (!token || token.length > 100) return null;
  const q = await serviceDb();
  const row = (
    await q.query<{
      id: string; user_id: string; email: string; aal: Assurance; display_name: string | null;
      role: Session["staffRole"]; technical: boolean; former_staff: boolean; idle_ok: boolean; stale: boolean;
    }>(
      `select s.id, s.user_id, u.email, s.aal, p.display_name, sm.role, coalesce(sm.technical and sm.role = 'educator', false) as technical,
              sm.role is null and exists (select 1 from staff_members x where x.user_id = s.user_id)
                and not exists (select 1 from family_members x where x.user_id = s.user_id)
                and not exists (select 1 from child_caregivers x where x.user_id = s.user_id) as former_staff,
              s.last_seen_at > now() - case when sm.role is null then make_interval(days => $2) else make_interval(hours => $3) end as idle_ok,
              s.last_seen_at < now() - interval '5 minutes' as stale
       from ve_auth.sessions s
       join auth.users u on u.id = s.user_id
       left join profiles p on p.id = s.user_id
       left join staff_members sm on sm.user_id = s.user_id and sm.active
       where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now()`,
      [sha256(token), FAMILY_IDLE_DAYS, STAFF_IDLE_HOURS],
    )
  ).rows[0];
  if (!row) return null;
  if (!row.idle_ok) {
    await q.query("update ve_auth.sessions set revoked_at = now() where id = $1", [row.id]);
    return null;
  }
  if (row.stale) await q.query("update ve_auth.sessions set last_seen_at = now() where id = $1", [row.id]);
  return { sessionId: row.id, userId: row.user_id, email: row.email, aal: row.aal, displayName: row.display_name, staffRole: row.role, technical: row.technical, formerStaff: row.former_staff };
}

export async function revokeSession(token: string) {
  const q = await serviceDb();
  await q.query("update ve_auth.sessions set revoked_at = now() where token_hash = $1 and revoked_at is null", [sha256(token)]);
}

export async function revokeAllSessions(userId: string, exceptSessionId?: string) {
  const q = await serviceDb();
  await q.query(
    "update ve_auth.sessions set revoked_at = now() where user_id = $1 and revoked_at is null and ($2::uuid is null or id <> $2::uuid)",
    [userId, exceptSessionId ?? null],
  );
}

/** Replace the current session with a fresh one (new token) at the given assurance level. */
async function rotate(q: Queryable, session: Session, aal: Assurance, meta: { ip: string; userAgent: string }) {
  await q.query("update ve_auth.sessions set revoked_at = now() where id = $1", [session.sessionId]);
  return createSession(session.userId, aal, meta);
}

// ---------- Multi-factor authentication (authenticator app) ----------
export async function mfaStatus(userId: string): Promise<"none" | "pending" | "verified"> {
  const q = await serviceDb();
  const f = (await q.query<{ verified_at: string | null }>("select verified_at from ve_auth.mfa_factors where user_id = $1", [userId])).rows[0];
  return !f ? "none" : f.verified_at ? "verified" : "pending";
}

/** Start (or restart) enrolment. Refused once a factor is verified. */
export async function beginMfaEnrollment(session: Session): Promise<{ secret: string; uri: string }> {
  const q = await serviceDb();
  const label = encodeURIComponent(`Village Explorers:${session.email}`);
  const uriFor = (secret: string) => `otpauth://totp/${label}?secret=${secret}&issuer=Village%20Explorers&digits=6&period=30`;
  if ((await mfaStatus(session.userId)) === "verified") throw new Error("An authenticator is already set up.");
  // Reuse a recent unfinished enrolment so a page refresh doesn't change the key.
  const pending = (
    await q.query<{ secret_enc: string }>(
      "select secret_enc from ve_auth.mfa_factors where user_id = $1 and verified_at is null and created_at > now() - interval '15 minutes'",
      [session.userId],
    )
  ).rows[0];
  if (pending) {
    const secret = decrypt(authSecret(), pending.secret_enc);
    return { secret, uri: uriFor(secret) };
  }
  const secret = newTotpSecret();
  await q.query(
    `insert into ve_auth.mfa_factors (user_id, secret_enc) values ($1, $2)
     on conflict (user_id) do update set secret_enc = excluded.secret_enc, verified_at = null, last_used_step = null, created_at = now()`,
    [session.userId, encrypt(authSecret(), secret)],
  );
  return { secret, uri: uriFor(secret) };
}

async function checkTotp(q: Queryable, userId: string, code: string, requireVerified: boolean) {
  const f = (
    await q.query<{ secret_enc: string; verified_at: string | null; last_used_step: string | null }>(
      "select secret_enc, verified_at, last_used_step from ve_auth.mfa_factors where user_id = $1 for update",
      [userId],
    )
  ).rows[0];
  if (!f || (requireVerified && !f.verified_at)) return false;
  const step = verifyTotp(decrypt(authSecret(), f.secret_enc), code.replace(/\s/g, ""), f.last_used_step === null ? null : Number(f.last_used_step));
  if (step === null) return false;
  await q.query("update ve_auth.mfa_factors set last_used_step = $2, verified_at = coalesce(verified_at, now()) where user_id = $1", [userId, step]);
  return true;
}

export type MfaResult =
  | { ok: true; token: string; maxAgeSeconds: number; recoveryCodes?: string[] }
  | { ok: false; reason: "invalid" | "rate_limited" };

export async function confirmMfaEnrollment(session: Session, code: string, meta: { ip: string; userAgent: string }): Promise<MfaResult> {
  const q = await serviceDb();
  if (!(await allow(q, "mfa", session.userId, LIMITS.mfaPerUser))) return { ok: false, reason: "rate_limited" };
  if (!(await checkTotp(q, session.userId, code, false))) return { ok: false, reason: "invalid" };
  await q.query("delete from ve_auth.recovery_codes where user_id = $1", [session.userId]);
  const codes = Array.from({ length: 8 }, () => {
    const raw = randomToken(6).replace(/[^A-Za-z0-9]/g, "x").toLowerCase().slice(0, 8);
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
  });
  for (const c of codes) {
    await q.query("insert into ve_auth.recovery_codes (user_id, code_hash) values ($1, $2)", [session.userId, hmac(authSecret(), `rc:${c}`)]);
  }
  await q.query("update staff_members set claim_by = null where user_id = $1", [session.userId]);
  await q.query("update ve_auth.mfa_factors set enrolled_session = $2 where user_id = $1", [session.userId, session.sessionId]);
  return { ok: true, token: "", maxAgeSeconds: 0, recoveryCodes: codes };
}

/**
 * After the recovery codes have been shown, the session that just completed
 * enrolment steps up to aal2. Only that session, and only within 10 minutes.
 */
export async function finishMfaEnrollment(session: Session, meta: { ip: string; userAgent: string }): Promise<MfaResult> {
  const q = await serviceDb();
  const { rows } = await q.query(
    `update ve_auth.mfa_factors set enrolled_session = null
     where user_id = $1 and enrolled_session = $2 and verified_at > now() - interval '10 minutes' returning user_id`,
    [session.userId, session.sessionId],
  );
  if (!rows.length) return { ok: false, reason: "invalid" };
  return { ok: true, ...(await rotate(q, session, "aal2", meta)) };
}

export async function verifyMfa(session: Session, code: string, meta: { ip: string; userAgent: string }): Promise<MfaResult> {
  const q = await serviceDb();
  if (!(await allow(q, "mfa", session.userId, LIMITS.mfaPerUser))) return { ok: false, reason: "rate_limited" };
  if (!(await checkTotp(q, session.userId, code, true))) return { ok: false, reason: "invalid" };
  return { ok: true, ...(await rotate(q, session, "aal2", meta)) };
}

/**
 * Lost authenticator: a recovery code removes the old authenticator, signs
 * out every other device and sends the person back through enrolment.
 */
export async function useRecoveryCode(session: Session, code: string, meta: { ip: string; userAgent: string }): Promise<MfaResult> {
  const q = await serviceDb();
  if (!(await allow(q, "mfa", session.userId, LIMITS.mfaPerUser))) return { ok: false, reason: "rate_limited" };
  const hash = hmac(authSecret(), `rc:${code.trim().toLowerCase()}`);
  const { rows } = await q.query<{ id: string }>(
    "update ve_auth.recovery_codes set used_at = now() where user_id = $1 and code_hash = $2 and used_at is null returning id",
    [session.userId, hash],
  );
  if (!rows[0]) return { ok: false, reason: "invalid" };
  await q.query("delete from ve_auth.mfa_factors where user_id = $1", [session.userId]);
  await q.query("delete from ve_auth.recovery_codes where user_id = $1", [session.userId]);
  await q.query("update ve_auth.sessions set revoked_at = now() where user_id = $1 and revoked_at is null and id <> $2", [session.userId, session.sessionId]);
  await q.query(
    "insert into audit_log (actor_id, action, entity, entity_id) values ($1, 'recover', 'mfa', $1::text)",
    [session.userId],
  );
  return { ok: true, ...(await rotate(q, session, "aal1", meta)) };
}

// ---------- Invitations ----------
export type InvitationPreview = { status: "valid" | "invalid"; email?: string; kind?: string };

/** What an invitation link holder may learn: whether it is valid and the address it was sent to. */
export async function previewInvitation(token: string): Promise<InvitationPreview> {
  if (!token || token.length < 32 || token.length > 200) return { status: "invalid" };
  const q = await serviceDb();
  const inv = (
    await q.query<{ email: string; kind: string }>(
      `select email, kind from invitations
       where token_hash = $1 and accepted_at is null and revoked_at is null and expires_at > now()`,
      [sha256(token)],
    )
  ).rows[0];
  return inv ? { status: "valid", email: inv.email, kind: inv.kind } : { status: "invalid" };
}

/**
 * Invited person asks for a sign-in code. Creates their (unverified) account
 * if needed; the code they receive is what verifies the email.
 */
export async function startInvitedSignIn(token: string, ip: string): Promise<RequestResult & { email?: string }> {
  const inv = await previewInvitation(token);
  if (inv.status !== "valid" || !inv.email) return { ok: false, reason: "invalid_email" };
  const q = await serviceDb();
  const existing = (await q.query<{ id: string }>("select id from auth.users where lower(email) = $1", [inv.email])).rows[0];
  if (!existing) {
    const id = isHosted()
      ? await createSupabaseUser(inv.email)
      : (await q.query<{ id: string }>("insert into auth.users (email) values ($1) returning id", [inv.email])).rows[0].id;
    await q.query("insert into profiles (id, display_name) values ($1, $2)", [id, inv.email.split("@")[0]]);
  }
  const r = await requestSignIn(inv.email, ip, `/invite/${token}`);
  return { ...r, email: inv.email };
}

/** Make sure a sign-in account exists for a new teammate. It opens nothing until add_team_member() runs. */
export async function ensureTeamAccount(rawEmail: string): Promise<string> {
  const email = normalizeEmail(rawEmail);
  if (!EMAIL_RE.test(email) || email.length > 254) throw new Error("Please enter a valid email address.");
  const q = await serviceDb();
  const existing = (await q.query("select 1 from auth.users where lower(email) = $1", [email])).rows.length;
  if (!existing) {
    if (isHosted()) await createSupabaseUser(email);
    else await q.query("insert into auth.users (email) values ($1)", [email]);
  }
  return email;
}

/** Development mailbox for fictional accounts. Never available in production. */
export async function devMailbox(limit = 30) {
  if (!devMailboxEnabled()) return [];
  const q = await serviceDb();
  return (
    await q.query<{ id: number; to_email: string; subject: string; body: string; created_at: string }>(
      "select id, to_email, subject, body, created_at from ve_auth.email_outbox order by id desc limit $1",
      [limit],
    )
  ).rows;
}
