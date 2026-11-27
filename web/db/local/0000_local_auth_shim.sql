-- LOCAL DEVELOPMENT ONLY. Never apply to a hosted database.
--
-- Stands in for the pieces of a managed auth provider (Supabase Auth) that the
-- real migrations depend on: an auth.users table, auth.uid() and the
-- "authenticated" / "anon" database roles. auth.uid() reads the same
-- request.jwt.claims setting Supabase uses, so the migrations and RLS policies
-- run unchanged on both.

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  created_at timestamptz not null default now()
);

create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub', '')::uuid
$$;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
end $$;

grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
