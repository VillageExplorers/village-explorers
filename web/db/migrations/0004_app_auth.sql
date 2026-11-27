-- App-owned sign-in state, kept in its own schema ("ve_auth") so it runs the
-- same on local Postgres and on Supabase. Supabase Auth owns identities
-- (auth.users) and email verification; the app owns its sessions, so a
-- revoked session ends on the very next request instead of when a token
-- expires (docs/ARCHITECTURE.md, D19).
--
-- Nothing in ve_auth is granted to "authenticated" or "anon": no family or
-- staff query can read it, and the Supabase Data API cannot expose it.

create schema if not exists ve_auth;
revoke all on schema ve_auth from public;

create table ve_auth.otp_requests (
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
create index on ve_auth.otp_requests (email, created_at desc);

create table ve_auth.sessions (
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
create index on ve_auth.sessions (user_id) where revoked_at is null;

create table ve_auth.mfa_factors (
  user_id uuid primary key references auth.users (id) on delete cascade,
  secret_enc text not null,          -- AES-256-GCM, key from VE_AUTH_SECRET
  verified_at timestamptz,
  last_used_step bigint,             -- refuses a code that was already used
  enrolled_session uuid,             -- the session that completed enrolment (may then step up once)
  created_at timestamptz not null default now()
);

create table ve_auth.recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz
);

create table ve_auth.rate_events (
  bucket text not null,
  key text not null,
  at timestamptz not null default now()
);
create index on ve_auth.rate_events (bucket, key, at desc);

-- Development mailbox: emails land here instead of being sent.
create table ve_auth.email_outbox (
  id bigint generated always as identity primary key,
  to_email text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now()
);
