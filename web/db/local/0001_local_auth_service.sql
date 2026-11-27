-- LOCAL DEVELOPMENT ONLY. Never apply to a hosted database.
--
-- Tables for the local email sign-in service (lib/auth/service.ts), which does
-- locally what Supabase Auth does in hosted environments: one-time codes and
-- links, sessions, authenticator-app MFA, recovery codes and rate limits.
-- None of these tables are granted to the "authenticated" role, so no family
-- or staff query can read them.

create table auth.otp_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code_hash text not null,          -- HMAC of the 6-digit code; the code itself is never stored
  link_hash text not null unique,   -- sha256 of the one-time link token
  next_path text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz,
  ip text
);
create index on auth.otp_requests (email, created_at desc);

create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique,  -- sha256 of the cookie value
  aal text not null default 'aal1' check (aal in ('aal1', 'aal2')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  user_agent text,
  ip text
);
create index on auth.sessions (user_id) where revoked_at is null;

create table auth.mfa_factors (
  user_id uuid primary key references auth.users (id) on delete cascade,
  secret_enc text not null,          -- AES-256-GCM, key from VE_AUTH_SECRET
  verified_at timestamptz,
  last_used_step bigint,             -- refuses a code that was already used
  enrolled_session uuid,             -- the session that completed enrolment (may then step up once)
  created_at timestamptz not null default now()
);

create table auth.recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz
);

create table auth.rate_events (
  bucket text not null,
  key text not null,
  at timestamptz not null default now()
);
create index on auth.rate_events (bucket, key, at desc);

-- Development mailbox: emails land here instead of being sent.
create table auth.email_outbox (
  id bigint generated always as identity primary key,
  to_email text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now()
);
