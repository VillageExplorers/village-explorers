-- Team access: who is on the Village Explorers team, and with what access.
--
-- 1. Only owners decide who is on the team. Until now an "admin" could write
--    to staff_members directly, which included making themselves an owner.
--    Direct writes are closed; the functions below are the only way in, they
--    require a two-step (aal2) owner session, and every change is audited.
-- 2. A new team account must be claimed (signed in, authenticator set up)
--    within 7 days, so a mistyped address doesn't stay open.
-- 3. An owner can reset a teammate's two-step sign-in when both the phone and
--    the recovery codes are lost. Nobody can reset their own.
-- 4. At least one active owner always remains.

alter table staff_members add column claim_by timestamptz;
comment on column staff_members.claim_by is
  'Set until the person first completes two-step sign-in. After it passes, sign-in deactivates the account.';

drop policy staff_manage on staff_members;

create or replace function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select session_aal() = 'aal2'
     and exists (select 1 from staff_members where user_id = auth.uid() and active and role = 'owner')
$$;

-- The four kinds of access an owner can give. "technical" is platform health
-- and support requests: an educator role with no families, plus the flag.
create or replace function team_role(p_access text) returns staff_role
language plpgsql immutable set search_path = public as $$
begin
  if p_access is null or p_access not in ('owner', 'admin', 'educator', 'technical') then raise exception 'choose a kind of access'; end if;
  return case p_access when 'technical' then 'educator' else p_access end::staff_role;
end $$;

-- Checks shared by every change to an existing teammate. Takes a lock, so two
-- owners can't remove each other at the same moment and leave nobody.
create or replace function team_target(p_user uuid) returns staff_members
language plpgsql security definer set search_path = public as $$
declare t staff_members%rowtype;
begin
  if not is_owner() then raise exception 'only an owner can change team access'; end if;
  lock table staff_members in share row exclusive mode;
  if not is_owner() then raise exception 'only an owner can change team access'; end if;
  if p_user = auth.uid() then raise exception 'you can''t change your own access; ask the other owner'; end if;
  select * into t from staff_members where user_id = p_user;
  if not found then raise exception 'that person isn''t on the team'; end if;
  return t;
end $$;

-- The sign-in account must already exist (the server creates it first).
create or replace function add_team_member(p_email text, p_name text, p_access text) returns uuid
language plpgsql security definer set search_path = public as $$
declare who uuid; r staff_role := team_role(p_access);
begin
  if not is_owner() then raise exception 'only an owner can change team access'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'enter the person''s name'; end if;
  select id into who from auth.users where lower(email) = lower(trim(p_email));
  if who is null then raise exception 'that sign-in account could not be prepared; try again'; end if;
  if exists (select 1 from staff_members where user_id = who) then
    raise exception 'that person is already on the team list; change their access there';
  end if;
  if exists (select 1 from family_members where user_id = who) or exists (select 1 from child_caregivers where user_id = who) then
    raise exception 'that email belongs to a family account; use a separate work email for the team';
  end if;
  insert into profiles (id, display_name) values (who, trim(p_name))
    on conflict (id) do update set display_name = excluded.display_name;
  insert into staff_members (user_id, role, technical, claim_by)
    values (who, r, p_access = 'technical', now() + interval '7 days');
  update ve_auth.sessions set revoked_at = now() where user_id = who and revoked_at is null;
  perform notify_admins(trim(p_name) || ' was added to the team', 'Access: ' || p_access || '.', '/admin/team',
                        'team:add:' || who || ':' || extract(epoch from now()), auth.uid());
  return who;
end $$;

create or replace function set_team_access(p_user uuid, p_access text) returns void
language plpgsql security definer set search_path = public as $$
declare t staff_members%rowtype; r staff_role := team_role(p_access);
begin
  t := team_target(p_user);
  update staff_members set role = r, technical = (p_access = 'technical') where user_id = p_user;
  -- Technical staff hold no families.
  if p_access = 'technical' then
    update staff_assignments set ended_at = now() where staff_id = p_user and ended_at is null;
  end if;
  update ve_auth.sessions set revoked_at = now() where user_id = p_user and revoked_at is null;
  perform notify_admins('A teammate''s access changed', 'New access: ' || p_access || '.', '/admin/team',
                        'team:access:' || p_user || ':' || extract(epoch from now()), auth.uid());
end $$;

create or replace function set_team_active(p_user uuid, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
declare t staff_members%rowtype;
begin
  t := team_target(p_user);
  update staff_members set active = p_active,
    claim_by = case when p_active and not exists (
      select 1 from ve_auth.mfa_factors where user_id = p_user and verified_at is not null) then now() + interval '7 days' end
  where user_id = p_user;
  if not p_active then
    -- Coming back later starts with no families; each is assigned again, with a reason.
    update staff_assignments set ended_at = now() where staff_id = p_user and ended_at is null;
  end if;
  update ve_auth.sessions set revoked_at = now() where user_id = p_user and revoked_at is null;
  perform notify_admins(case when p_active then 'A teammate''s access was restored' else 'A teammate''s access was removed' end, '', '/admin/team',
                        'team:active:' || p_user || ':' || extract(epoch from now()), auth.uid());
end $$;

create or replace function reset_team_mfa(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t staff_members%rowtype; who text;
begin
  t := team_target(p_user);
  if not t.active then raise exception 'restore this person''s access first'; end if;
  delete from ve_auth.mfa_factors where user_id = p_user;
  delete from ve_auth.recovery_codes where user_id = p_user;
  update ve_auth.sessions set revoked_at = now() where user_id = p_user and revoked_at is null;
  update staff_members set claim_by = now() + interval '7 days' where user_id = p_user;
  insert into audit_log (actor_id, action, entity, entity_id) values (auth.uid(), 'reset', 'mfa', p_user::text);
  select display_name into who from profiles where id = p_user;
  perform notify_admins('Two-step sign-in was reset for ' || coalesce(who, 'a teammate'),
                        'They set up a new authenticator the next time they sign in. If you didn''t expect this, ask the other owner.',
                        '/admin/team', 'team:mfa:' || p_user || ':' || extract(epoch from now()), auth.uid());
end $$;

create or replace function team_overview() returns table (
  user_id uuid, display_name text, email text, access text, active boolean, mfa boolean,
  claim_by timestamptz, last_seen timestamptz, families int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'only an owner can see team access'; end if;
  return query
    select s.user_id, p.display_name, u.email::text,
           case when s.technical and s.role = 'educator' then 'technical' else s.role::text end,
           s.active,
           exists (select 1 from ve_auth.mfa_factors f where f.user_id = s.user_id and f.verified_at is not null),
           s.claim_by,
           (select max(x.last_seen_at) from ve_auth.sessions x where x.user_id = s.user_id and x.aal = 'aal2'),
           (select count(*)::int from staff_assignments a where a.staff_id = s.user_id and a.ended_at is null)
    from staff_members s join profiles p on p.id = s.user_id join auth.users u on u.id = s.user_id
    order by s.active desc, s.role, p.display_name;
end $$;

-- ============ Grants ============
revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;
grant execute on function
  is_owner(), add_team_member(text, text, text), set_team_access(uuid, text), set_team_active(uuid, boolean),
  reset_team_mfa(uuid), team_overview()
  to authenticated;
revoke execute on function team_role(text), team_target(uuid) from public, anon, authenticated;
