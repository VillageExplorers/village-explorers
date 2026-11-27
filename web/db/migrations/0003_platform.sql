-- Directive 003: stronger access rules and the learning cycle.
--
-- 1. Guardianship is explicit per child (child_guardians), so blended families
--    work: a step-parent can be on the family account without seeing a
--    partner's child, and a co-guardian can see a child without managing
--    that child's caregivers.
-- 2. Staff see family records only for families they are assigned to, and
--    only from a session that passed multi-factor authentication (aal2).
--    Being an admin opens the family directory, not every child's record.
-- 3. Learning cycle records: scheduled activities, materials checklists,
--    completions, richer observations, weekly check-ins and staff review.
-- 4. Data lifecycle: export, deletion request with a grace period, purge.
-- 5. Membership status never gates access to records a family already has;
--    entitlements only limit what can be added.

-- ---------- Session assurance ----------
create or replace function session_aal() returns text
language sql stable as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1')
$$;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select session_aal() = 'aal2'
     and exists (select 1 from staff_members where user_id = auth.uid() and active)
$$;

create or replace function is_staff_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select session_aal() = 'aal2'
     and exists (select 1 from staff_members where user_id = auth.uid() and active and role in ('owner', 'admin'))
$$;

-- ---------- New tables ----------
create table child_guardians (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references children (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  relationship text not null default 'parent',
  can_manage_caregivers boolean not null default false,
  status caregiver_status not null default 'active',
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (child_id, user_id)
);
create index on child_guardians (user_id) where status = 'active';

-- Which staff member works with which family, and why. Ending an assignment
-- ends that staff member's access to the family's records.
create table staff_assignments (
  staff_id uuid not null references staff_members (user_id) on delete cascade,
  family_id uuid not null references families (id) on delete cascade,
  reason text not null check (length(reason) >= 5),
  assigned_by uuid references profiles (id),
  assigned_at timestamptz not null default now(),
  ended_at timestamptz,
  primary key (staff_id, family_id)
);

alter table invitations drop constraint invitations_kind_check;
alter table invitations add constraint invitations_kind_check check (kind in ('account_holder', 'co_guardian', 'caregiver'));

-- Personal adaptations belong to one child and are only visible to adults who can see that child's plan.
alter table resource_adaptations
  add column child_id uuid references children (id) on delete cascade,
  add column adapted_from uuid references resource_adaptations (id) on delete set null,
  add column informed_by uuid references observations (id) on delete set null;

alter table plan_items
  add column scheduled_on date,
  add column informed_by uuid references observations (id) on delete set null;

alter table observations
  add column interests text[] not null default '{}',
  add column discoveries text,
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references profiles (id),
  add column staff_note text;

-- Shared materials checklist for one planned activity.
create table plan_item_progress (
  plan_item_id uuid primary key references plan_items (id) on delete cascade,
  child_id uuid not null references children (id) on delete cascade,
  materials_checked text[] not null default '{}',
  updated_by uuid references profiles (id),
  updated_at timestamptz not null default now()
);

create table activity_completions (
  id uuid primary key default gen_random_uuid(),
  plan_item_id uuid not null references plan_items (id) on delete cascade,
  child_id uuid not null references children (id) on delete cascade,
  completed_by uuid not null references profiles (id),
  -- Participation, never a score.
  participation text not null check (participation in ('dove_in', 'joined_some', 'watched', 'not_today')),
  observation_id uuid references observations (id) on delete set null,
  completed_at timestamptz not null default now()
);
create index on activity_completions (child_id, completed_at desc);

create table weekly_checkins (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references children (id) on delete cascade,
  week_start date not null,
  author_id uuid not null references profiles (id),
  mood text check (mood in ('sunny', 'mixed', 'cloudy')),
  highlights text,
  tricky text,
  next_week text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references profiles (id),
  staff_note text
);
create index on weekly_checkins (child_id, week_start desc);

-- Kept after a purge so there is a record that the deletion happened.
-- No foreign key and no personal details.
create table deletion_requests (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  requested_by uuid,
  requested_at timestamptz not null default now(),
  purge_after timestamptz not null,
  canceled_at timestamptz,
  completed_at timestamptz
);

-- A plan item's child must match the child on its progress and completions.
create or replace function check_item_child() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from plan_items i join weekly_plans p on p.id = i.plan_id
    where i.id = new.plan_item_id and p.child_id = new.child_id
  ) then
    raise exception 'activity does not belong to this child';
  end if;
  return new;
end $$;
create trigger progress_child before insert or update on plan_item_progress for each row execute function check_item_child();
create trigger completion_child before insert or update on activity_completions for each row execute function check_item_child();

-- A guardian link needs the adult to be on the family account first.
create or replace function check_guardian_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from family_members where family_id = child_family(new.child_id) and user_id = new.user_id) then
    raise exception 'guardian must belong to the family account';
  end if;
  return new;
end $$;
create trigger guardian_member before insert or update on child_guardians for each row execute function check_guardian_member();

-- ---------- Helpers ----------
create or replace function is_child_guardian(child uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from child_guardians where child_id = child and user_id = auth.uid() and status = 'active')
$$;

create or replace function staff_family(fam uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff() and exists (
    select 1 from staff_assignments where staff_id = auth.uid() and family_id = fam and ended_at is null)
$$;

create or replace function can_manage_child(child uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from child_guardians where child_id = child and user_id = auth.uid()
                 and status = 'active' and can_manage_caregivers)
      or (is_staff_admin() and staff_family(child_family(child)))
$$;

create or replace function child_perm(child uuid, perm text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  fam uuid := child_family(child);
  link child_caregivers%rowtype;
begin
  if fam is null or auth.uid() is null then return false; end if;
  if staff_family(fam) or is_child_guardian(child) then return true; end if;
  select * into link from child_caregivers where child_id = child and user_id = auth.uid() and status = 'active';
  if not found then return false; end if;
  return case perm
    when 'access' then true
    when 'view_plan' then link.can_view_plan
    when 'log_observations' then link.can_log_observations
    when 'view_photos' then link.can_view_photos
    when 'upload_photos' then link.can_upload_photos
    when 'view_support_needs' then link.can_view_support_needs
    when 'view_documents' then link.can_view_documents
    when 'message_team' then link.can_message_team
    else false
  end;
end $$;

create or replace function can_view_child_photos(child uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare fam uuid := child_family(child);
begin
  if not child_perm(child, 'view_photos') then return false; end if;
  if not consent_granted(fam, child, 'photo_storage') then return false; end if;
  if staff_family(fam) or is_child_guardian(child) then return true; end if;
  return consent_granted(fam, child, 'photo_sharing_with_caregivers');
end $$;

create or replace function has_family_access(fam uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select staff_family(fam) or is_guardian(fam) or exists (
    select 1 from child_caregivers cc join children c on c.id = cc.child_id
    where c.family_id = fam and cc.user_id = auth.uid() and cc.status = 'active'
  )
$$;

create or replace function profile_visible(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select target = auth.uid()
    or exists (select 1 from staff_members s where s.user_id = target and s.active)
    or is_staff_admin() -- family directory
    or exists (select 1 from family_members a join family_members b on a.family_id = b.family_id
               where a.user_id = auth.uid() and b.user_id = target)
    or exists (
      select 1 from children c
      where (staff_family(c.family_id) or is_child_guardian(c.id)
             or exists (select 1 from child_caregivers me where me.child_id = c.id and me.user_id = auth.uid() and me.status = 'active'))
        and (exists (select 1 from child_guardians g where g.child_id = c.id and g.user_id = target and g.status = 'active')
             or exists (select 1 from child_caregivers cc where cc.child_id = c.id and cc.user_id = target and cc.status = 'active'))
    )
$$;

-- ---------- Audit: restricted, append-only, redacted on purge ----------
create or replace function audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
  fam uuid;
  purging text := current_setting('ve.purging', true);
begin
  fam := coalesce(
    (rec ->> 'family_id')::uuid,
    case when rec ? 'child_id' then child_family((rec ->> 'child_id')::uuid) end
  );
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, coalesce(rec ->> 'id', rec ->> 'child_id', rec ->> 'family_id'), fam,
          case
            when purging is not null and purging <> '' then jsonb_build_object('purged', true)
            when tg_op = 'UPDATE' then jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new))
            else rec
          end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['child_guardians', 'staff_assignments', 'learning_profiles', 'resource_adaptations'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on %1$I for each row execute function audit_row()', t);
  end loop;
end $$;

-- Append-only, with one narrow exception: a family purge may redact that
-- family's audit details and remove its consent history.
create or replace function audit_log_guard() returns trigger
language plpgsql as $$
declare purging text := current_setting('ve.purging', true);
begin
  if tg_op = 'UPDATE' and purging is not null and purging <> '' and old.family_id::text = purging
     and new.details = '{"redacted": true}'::jsonb and new.action = old.action and new.entity = old.entity then
    return new;
  end if;
  raise exception 'audit_log is append-only';
end $$;

create or replace function consent_guard() returns trigger
language plpgsql as $$
declare purging text := current_setting('ve.purging', true);
begin
  if tg_op = 'DELETE' and purging is not null and purging <> '' and old.family_id::text = purging then
    return old;
  end if;
  raise exception 'consent_records is append-only';
end $$;

drop trigger audit_log_no_update on audit_log;
drop trigger consent_no_update on consent_records;
create trigger audit_log_no_update before update or delete on audit_log for each row execute function audit_log_guard();
create trigger consent_no_update before update or delete on consent_records for each row execute function consent_guard();

-- ---------- Row-level security ----------
do $$
declare t text;
begin
  foreach t in array array['child_guardians', 'staff_assignments', 'plan_item_progress', 'activity_completions',
                           'weekly_checkins', 'deletion_requests'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
  end loop;
end $$;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Replace policies that used family-wide guardianship or unscoped staff access.
drop policy families_read on families;
drop policy families_update on families;
drop policy households_write on households;
drop policy members_read on family_members;
drop policy members_manage on family_members;
drop policy children_insert on children;
drop policy children_update on children;
drop policy children_delete on children;
drop policy caregivers_read on child_caregivers;
drop policy caregivers_manage on child_caregivers;
drop policy invitations_read on invitations;
drop policy invitations_revoke on invitations;
drop policy invitation_children_read on invitation_children;
drop policy profile_write on learning_profiles;
drop policy support_write on child_support_needs;
drop policy adaptations_read on resource_adaptations;
drop policy adaptations_write on resource_adaptations;
drop policy plans_read on weekly_plans;
drop policy plans_write on weekly_plans;
drop policy items_read on plan_items;
drop policy items_write on plan_items;
drop policy obs_read on observations;
drop policy obs_delete on observations;
drop policy docs_read on documents;
drop policy docs_insert on documents;
drop policy docs_delete on documents;
drop policy threads_read on message_threads;
drop policy threads_insert on message_threads;
drop policy membership_read on family_memberships;
drop policy consent_read on consent_records;
drop policy consent_insert on consent_records;
drop policy audit_read on audit_log;

-- families: admins see the directory (names and membership), records need an assignment
create policy families_read on families for select using (has_family_access(id) or is_staff_admin());
create policy families_update on families for update
  using (is_account_holder(id) or (is_staff_admin() and staff_family(id)))
  with check (is_account_holder(id) or (is_staff_admin() and staff_family(id)));
create policy households_write on households for all
  using (is_account_holder(family_id) or staff_family(family_id))
  with check (is_account_holder(family_id) or staff_family(family_id));

create policy members_read on family_members for select
  using (is_guardian(family_id) or staff_family(family_id) or is_staff_admin() or user_id = auth.uid());
create policy members_manage on family_members for all
  using (is_account_holder(family_id) or (is_staff_admin() and staff_family(family_id)))
  with check (is_account_holder(family_id) or (is_staff_admin() and staff_family(family_id)));

-- guardianship per child: only assigned admins change it (invitations create it)
create policy guardians_read on child_guardians for select
  using (user_id = auth.uid() or is_guardian(child_family(child_id)) or staff_family(child_family(child_id)));
create policy guardians_manage on child_guardians for all
  using (is_staff_admin() and staff_family(child_family(child_id)))
  with check (is_staff_admin() and staff_family(child_family(child_id)));

create policy children_insert on children for insert with check (is_guardian(family_id) or staff_family(family_id));
create policy children_update on children for update
  using (is_child_guardian(id) or staff_family(family_id)) with check (is_child_guardian(id) or staff_family(family_id));
create policy children_delete on children for delete
  using ((is_account_holder(family_id) and is_child_guardian(id)) or (is_staff_admin() and staff_family(family_id)));

create policy caregivers_read on child_caregivers for select
  using (user_id = auth.uid() or is_child_guardian(child_id) or staff_family(child_family(child_id)));
create policy caregivers_manage on child_caregivers for all
  using (can_manage_child(child_id)) with check (can_manage_child(child_id));

create policy invitations_read on invitations for select using (is_guardian(family_id) or staff_family(family_id));
create policy invitations_revoke on invitations for update
  using (created_by = auth.uid() or (is_staff_admin() and staff_family(family_id)))
  with check (created_by = auth.uid() or (is_staff_admin() and staff_family(family_id)));
create policy invitation_children_read on invitation_children for select
  using (exists (select 1 from invitations i where i.id = invitation_id));

create policy profile_write on learning_profiles for all
  using (is_child_guardian(child_id) or staff_family(child_family(child_id)))
  with check (is_child_guardian(child_id) or staff_family(child_family(child_id)));
create policy support_write on child_support_needs for all
  using (is_child_guardian(child_id) or staff_family(child_family(child_id)))
  with check (is_child_guardian(child_id) or staff_family(child_family(child_id)));

create policy adaptations_read on resource_adaptations for select
  using ((child_id is null and (is_staff() or status = 'published'))
         or (child_id is not null and (staff_family(child_family(child_id))
             or (status = 'published' and child_perm(child_id, 'view_plan')))));
create policy adaptations_write on resource_adaptations for all
  using (is_staff() and (child_id is null or staff_family(child_family(child_id))))
  with check (is_staff() and (child_id is null or staff_family(child_family(child_id))));

create policy plans_read on weekly_plans for select
  using (staff_family(child_family(child_id)) or (status = 'published' and child_perm(child_id, 'view_plan')));
create policy plans_write on weekly_plans for all
  using (staff_family(child_family(child_id))) with check (staff_family(child_family(child_id)));
create policy items_read on plan_items for select using (exists (
  select 1 from weekly_plans p where p.id = plan_id
    and (staff_family(child_family(p.child_id)) or (p.status = 'published' and child_perm(p.child_id, 'view_plan')))));
create policy items_write on plan_items for all
  using (exists (select 1 from weekly_plans p where p.id = plan_id and staff_family(child_family(p.child_id))))
  with check (exists (select 1 from weekly_plans p where p.id = plan_id and staff_family(child_family(p.child_id))));

create policy obs_read on observations for select using (
  author_id = auth.uid() or staff_family(child_family(child_id)) or is_child_guardian(child_id)
  or child_perm(child_id, 'log_observations'));
create policy obs_delete on observations for delete using (
  author_id = auth.uid() or is_child_guardian(child_id) or (is_staff_admin() and staff_family(child_family(child_id))));

create policy progress_rw on plan_item_progress for all
  using (child_perm(child_id, 'view_plan') and exists (select 1 from plan_items i where i.id = plan_item_id))
  with check (child_perm(child_id, 'view_plan') and exists (select 1 from plan_items i where i.id = plan_item_id));

create policy completions_read on activity_completions for select using (
  completed_by = auth.uid() or staff_family(child_family(child_id)) or is_child_guardian(child_id)
  or child_perm(child_id, 'view_plan'));
create policy completions_insert on activity_completions for insert with check (
  completed_by = auth.uid()
  and (is_child_guardian(child_id) or child_perm(child_id, 'log_observations'))
  and exists (select 1 from plan_items i where i.id = plan_item_id));

create policy checkins_read on weekly_checkins for select using (
  author_id = auth.uid() or staff_family(child_family(child_id)) or is_child_guardian(child_id)
  or child_perm(child_id, 'log_observations'));
create policy checkins_insert on weekly_checkins for insert with check (
  author_id = auth.uid() and (is_child_guardian(child_id) or child_perm(child_id, 'log_observations')));

create policy docs_read on documents for select using (
  case
    when kind = 'photo' then can_view_child_photos(child_id)
      and (uploaded_by = auth.uid() or staff_family(family_id) or is_child_guardian(child_id) or share_with_caregivers)
    when staff_family(family_id) then true
    when child_id is null then is_guardian(family_id)
    else is_child_guardian(child_id) or child_perm(child_id, 'view_documents')
  end);
create policy docs_insert on documents for insert with check (
  uploaded_by = auth.uid() and (
    (kind = 'photo' and child_perm(child_id, 'upload_photos') and consent_granted(family_id, child_id, 'photo_storage'))
    or (kind <> 'photo' and (staff_family(family_id)
        or (child_id is null and is_guardian(family_id))
        or (child_id is not null and is_child_guardian(child_id))))
  ));
create policy docs_delete on documents for delete using (
  (child_id is not null and is_child_guardian(child_id))
  or (child_id is null and is_account_holder(family_id))
  or (is_staff_admin() and staff_family(family_id))
  or (kind = 'photo' and uploaded_by = auth.uid()));

create policy threads_read on message_threads for select using (
  staff_family(family_id)
  or (child_id is null and is_guardian(family_id))
  or (child_id is not null and (is_child_guardian(child_id) or child_perm(child_id, 'message_team'))));
create policy threads_insert on message_threads for insert with check (
  created_by = auth.uid() and (
    staff_family(family_id)
    or (child_id is null and is_guardian(family_id))
    or (child_id is not null and (is_child_guardian(child_id) or child_perm(child_id, 'message_team')))));

create policy membership_read on family_memberships for select
  using (is_guardian(family_id) or staff_family(family_id) or is_staff_admin());

create policy consent_read on consent_records for select using (is_guardian(family_id) or staff_family(family_id));
create policy consent_insert on consent_records for insert with check (
  recorded_by = auth.uid() and (
    (child_id is null and is_guardian(family_id))
    or (child_id is not null and is_child_guardian(child_id))));

-- Audit history: owners and admins only, and only from an MFA session.
create policy audit_read on audit_log for select using (is_staff_admin());

create policy assignments_read on staff_assignments for select using (staff_id = auth.uid() or is_staff_admin());

create policy deletion_read on deletion_requests for select
  using (is_guardian(family_id) or (is_staff_admin() and staff_family(family_id)));

-- ---------- Functions the app calls ----------

create or replace function admin_create_family(p_name text, p_plan text) returns uuid
language plpgsql security definer set search_path = public as $$
declare fam uuid;
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  if length(trim(p_name)) < 2 then raise exception 'family name is required'; end if;
  insert into families (name) values (trim(p_name)) returning id into fam;
  insert into staff_assignments (staff_id, family_id, reason, assigned_by)
  values (auth.uid(), fam, 'Created the family account', auth.uid());
  insert into family_memberships (family_id, plan_code, status) values (fam, p_plan, 'trialing');
  return fam;
end $$;

create or replace function assign_staff(p_family uuid, p_staff uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  insert into staff_assignments (staff_id, family_id, reason, assigned_by)
  values (p_staff, p_family, p_reason, auth.uid())
  on conflict (staff_id, family_id) do update
    set ended_at = null, reason = excluded.reason, assigned_by = excluded.assigned_by, assigned_at = now();
end $$;

create or replace function end_staff_assignment(p_family uuid, p_staff uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (is_staff_admin() or p_staff = auth.uid()) then raise exception 'admins only'; end if;
  update staff_assignments set ended_at = now() where staff_id = p_staff and family_id = p_family and ended_at is null;
end $$;

drop function create_invitation(uuid, text, text, uuid[], text, text, uuid, jsonb, interval);
create function create_invitation(
  p_family uuid, p_email text, p_kind text, p_child_ids uuid[], p_token text,
  p_relationship text default null, p_household uuid default null,
  p_permissions jsonb default '{}'::jsonb, p_ttl interval default interval '7 days'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv uuid;
begin
  if length(p_token) < 32 then raise exception 'token too short'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'email is not valid'; end if;
  if p_ttl > interval '14 days' then raise exception 'invitations last at most 14 days'; end if;
  if exists (select 1 from unnest(p_child_ids) c where child_family(c) is distinct from p_family) then
    raise exception 'child is not in this family';
  end if;
  if p_household is not null and not exists (select 1 from households where id = p_household and family_id = p_family) then
    raise exception 'household is not in this family';
  end if;

  if p_kind = 'caregiver' then
    if coalesce(array_length(p_child_ids, 1), 0) = 0 then raise exception 'a caregiver invitation needs at least one child'; end if;
    if exists (select 1 from unnest(p_child_ids) c where not can_manage_child(c)) then
      raise exception 'not allowed to invite caregivers for this child';
    end if;
  elsif p_kind = 'account_holder' then
    if not (is_staff_admin() and staff_family(p_family)) then raise exception 'only an assigned admin can invite an account holder'; end if;
    if exists (select 1 from family_members where family_id = p_family and role = 'account_holder') then
      raise exception 'this family already has an account holder';
    end if;
  elsif p_kind = 'co_guardian' then
    if not ((is_staff_admin() and staff_family(p_family))
            or (is_account_holder(p_family) and not exists (select 1 from unnest(p_child_ids) c where not can_manage_child(c)))) then
      raise exception 'only the account holder or an assigned admin can invite a guardian';
    end if;
  else
    raise exception 'unknown invitation kind';
  end if;

  insert into invitations (family_id, email, kind, relationship, household_id, permissions, token_hash, expires_at, created_by)
  values (p_family, lower(trim(p_email)), p_kind, p_relationship, p_household, p_permissions,
          encode(sha256(convert_to(p_token, 'UTF8')), 'hex'), now() + p_ttl, auth.uid())
  returning id into inv;
  insert into invitation_children (invitation_id, child_id) select inv, unnest(p_child_ids);
  return inv;
end $$;

create or replace function accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  inv invitations%rowtype;
  me auth.users%rowtype;
  p jsonb;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into inv from invitations
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  for update;
  if not found or inv.revoked_at is not null or inv.accepted_at is not null or inv.expires_at < now() then
    raise exception 'invitation is not valid';
  end if;
  select * into me from auth.users where id = auth.uid();
  if lower(me.email) is distinct from inv.email then raise exception 'invitation was sent to a different email'; end if;
  if me.email_confirmed_at is null then raise exception 'email address is not verified'; end if;

  p := inv.permissions;
  if inv.kind in ('account_holder', 'co_guardian') then
    insert into family_members (family_id, user_id, role, household_id)
    values (inv.family_id, auth.uid(), inv.kind::guardian_role, inv.household_id)
    on conflict (family_id, user_id) do nothing;
    insert into child_guardians (child_id, user_id, relationship, can_manage_caregivers)
    select ic.child_id, auth.uid(), coalesce(inv.relationship, 'parent'),
           coalesce((p ->> 'can_manage_caregivers')::boolean, inv.kind = 'account_holder')
    from invitation_children ic where ic.invitation_id = inv.id
    on conflict (child_id, user_id) do update set status = 'active', revoked_at = null,
      can_manage_caregivers = excluded.can_manage_caregivers;
  else
    insert into child_caregivers (child_id, user_id, relationship, household_id, invited_by,
      can_view_plan, can_log_observations, can_view_photos, can_upload_photos,
      can_view_support_needs, can_view_documents, can_message_team)
    select ic.child_id, auth.uid(), coalesce(inv.relationship, 'caregiver'), inv.household_id, inv.created_by,
      coalesce((p ->> 'can_view_plan')::boolean, true),
      coalesce((p ->> 'can_log_observations')::boolean, false),
      coalesce((p ->> 'can_view_photos')::boolean, false),
      coalesce((p ->> 'can_upload_photos')::boolean, false),
      coalesce((p ->> 'can_view_support_needs')::boolean, false),
      coalesce((p ->> 'can_view_documents')::boolean, false),
      coalesce((p ->> 'can_message_team')::boolean, false)
    from invitation_children ic where ic.invitation_id = inv.id
    on conflict (child_id, user_id) do update set status = 'active', revoked_at = null,
      can_view_plan = excluded.can_view_plan, can_log_observations = excluded.can_log_observations,
      can_view_photos = excluded.can_view_photos, can_upload_photos = excluded.can_upload_photos,
      can_view_support_needs = excluded.can_view_support_needs, can_view_documents = excluded.can_view_documents,
      can_message_team = excluded.can_message_team;
  end if;

  update invitations set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  return inv.family_id;
end $$;

-- Ends a caregiver's access to one child at once. The next query they make sees nothing.
create or replace function revoke_caregiver(p_child uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_manage_child(p_child) then raise exception 'not allowed to manage caregivers for this child'; end if;
  update child_caregivers set status = 'revoked', revoked_at = now()
  where child_id = p_child and user_id = p_user and status = 'active';
  if not found then raise exception 'no active caregiver link'; end if;
end $$;

create or replace function duplicate_master(p_master uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare copy_id uuid;
begin
  if not is_staff() then raise exception 'staff only'; end if;
  insert into master_resources (kind, title, theme, age_min, age_max, minutes, body, status, duplicated_from, created_by)
  select kind, title || ' (copy)', theme, age_min, age_max, minutes, body, 'draft', id, auth.uid()
  from master_resources where id = p_master returning id into copy_id;
  if copy_id is null then raise exception 'master not found'; end if;
  insert into resource_adaptations (master_id, label, changes, status, created_by, adapted_from)
  select copy_id, label, changes, 'draft', auth.uid(), id from resource_adaptations where master_id = p_master and child_id is null;
  return copy_id;
end $$;

-- A child-specific version of an activity, optionally prompted by an observation.
create or replace function personalize_adaptation(
  p_master uuid, p_child uuid, p_label text, p_changes jsonb,
  p_from uuid default null, p_observation uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if not staff_family(child_family(p_child)) then raise exception 'not assigned to this family'; end if;
  insert into resource_adaptations (master_id, label, changes, status, created_by, child_id, adapted_from, informed_by)
  values (p_master, p_label, coalesce(p_changes, '{}'::jsonb), 'draft', auth.uid(), p_child, p_from, p_observation)
  returning id into a;
  return a;
end $$;

drop function publish_plan(uuid);
create function publish_plan(p_plan uuid) returns void
language plpgsql security definer set search_path = public as $$
declare kid uuid;
begin
  select child_id into kid from weekly_plans where id = p_plan;
  if kid is null or not staff_family(child_family(kid)) then raise exception 'not assigned to this family'; end if;
  if exists (select 1 from plan_items i join master_resources m on m.id = i.master_id
             where i.plan_id = p_plan and m.status <> 'published') then
    raise exception 'publish the library activities in this plan first';
  end if;
  -- Personal adaptations go live with the plan that uses them.
  update resource_adaptations set status = 'published'
  where child_id = kid and id in (select adaptation_id from plan_items where plan_id = p_plan);
  update weekly_plans set status = 'published', published_at = now() where id = p_plan;
end $$;

create or replace function unpublish_plan(p_plan uuid) returns void
language plpgsql security definer set search_path = public as $$
declare kid uuid;
begin
  select child_id into kid from weekly_plans where id = p_plan;
  if kid is null or not staff_family(child_family(kid)) then raise exception 'not assigned to this family'; end if;
  update weekly_plans set status = 'draft', published_at = null where id = p_plan;
end $$;

create or replace function review_feedback(p_kind text, p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare kid uuid;
begin
  if p_kind = 'observation' then select child_id into kid from observations where id = p_id;
  elsif p_kind = 'checkin' then select child_id into kid from weekly_checkins where id = p_id;
  else raise exception 'unknown feedback kind'; end if;
  if kid is null or not staff_family(child_family(kid)) then raise exception 'not assigned to this family'; end if;
  if p_kind = 'observation' then
    update observations set reviewed_at = now(), reviewed_by = auth.uid(), staff_note = nullif(trim(p_note), '') where id = p_id;
  else
    update weekly_checkins set reviewed_at = now(), reviewed_by = auth.uid(), staff_note = nullif(trim(p_note), '') where id = p_id;
  end if;
end $$;

-- Export: runs with the caller's own permissions, so it returns exactly what
-- that person is allowed to see and nothing more.
create or replace function export_family_data(p_family uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'exported_at', now(),
    'family', (select to_jsonb(f) from families f where f.id = p_family),
    'membership', (select to_jsonb(m) from family_memberships m where m.family_id = p_family),
    'households', coalesce((select jsonb_agg(to_jsonb(h)) from households h where h.family_id = p_family), '[]'),
    'children', coalesce((
      select jsonb_agg(jsonb_build_object(
        'child', to_jsonb(c),
        'learning_profile', (select to_jsonb(lp) from learning_profiles lp where lp.child_id = c.id),
        'support_needs', (select to_jsonb(s) from child_support_needs s where s.child_id = c.id),
        'weekly_plans', coalesce((select jsonb_agg(jsonb_build_object('plan', to_jsonb(p),
             'items', coalesce((select jsonb_agg(to_jsonb(i)) from plan_items i where i.plan_id = p.id), '[]')))
           from weekly_plans p where p.child_id = c.id), '[]'),
        'completions', coalesce((select jsonb_agg(to_jsonb(a)) from activity_completions a where a.child_id = c.id), '[]'),
        'observations', coalesce((select jsonb_agg(to_jsonb(o)) from observations o where o.child_id = c.id), '[]'),
        'checkins', coalesce((select jsonb_agg(to_jsonb(w)) from weekly_checkins w where w.child_id = c.id), '[]'),
        'caregivers', coalesce((select jsonb_agg(to_jsonb(cc)) from child_caregivers cc where cc.child_id = c.id), '[]')
      )) from children c where c.family_id = p_family), '[]'),
    'documents', coalesce((select jsonb_agg(to_jsonb(d) - 'storage_path') from documents d where d.family_id = p_family), '[]'),
    'consent_history', coalesce((select jsonb_agg(to_jsonb(cr) order by cr.recorded_at) from consent_records cr where cr.family_id = p_family), '[]')
  )
$$;

create or replace function request_family_deletion(p_family uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare when_ timestamptz := now() + interval '30 days';
begin
  if not is_account_holder(p_family) then raise exception 'only the account holder can request deletion'; end if;
  if exists (select 1 from deletion_requests where family_id = p_family and canceled_at is null and completed_at is null) then
    raise exception 'a deletion request is already open';
  end if;
  insert into deletion_requests (family_id, requested_by, purge_after) values (p_family, auth.uid(), when_);
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'request', 'family_deletion', p_family::text, p_family, jsonb_build_object('purge_after', when_));
  return when_;
end $$;

create or replace function cancel_family_deletion(p_family uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (is_account_holder(p_family) or (is_staff_admin() and staff_family(p_family))) then raise exception 'not allowed'; end if;
  update deletion_requests set canceled_at = now() where family_id = p_family and canceled_at is null and completed_at is null;
  insert into audit_log (actor_id, action, entity, entity_id, family_id) values (auth.uid(), 'cancel', 'family_deletion', p_family::text, p_family);
end $$;

-- Permanently removes a family once its grace period has passed. Returns the
-- storage paths the server must delete and accounts left with no links.
create or replace function purge_family(p_family uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  req deletion_requests%rowtype;
  paths text[];
  people uuid[];
  orphans uuid[];
begin
  if not (is_staff_admin() and staff_family(p_family)) then raise exception 'only an assigned admin can purge'; end if;
  select * into req from deletion_requests
  where family_id = p_family and canceled_at is null and completed_at is null order by requested_at desc limit 1;
  if not found then raise exception 'no open deletion request'; end if;
  if req.purge_after > now() then raise exception 'grace period has not ended'; end if;

  select coalesce(array_agg(storage_path), '{}') into paths from documents where family_id = p_family;
  select coalesce(array_agg(distinct u), '{}') into people from (
    select user_id u from family_members where family_id = p_family
    union select cc.user_id from child_caregivers cc join children c on c.id = cc.child_id where c.family_id = p_family
  ) x;

  perform set_config('ve.purging', p_family::text, true);
  update audit_log set details = '{"redacted": true}'::jsonb where family_id = p_family;
  delete from families where id = p_family;
  perform set_config('ve.purging', '', true);

  select coalesce(array_agg(u), '{}') into orphans from unnest(people) u
  where not exists (select 1 from family_members where user_id = u)
    and not exists (select 1 from child_caregivers where user_id = u)
    and not exists (select 1 from staff_members where user_id = u);

  update deletion_requests set completed_at = now() where id = req.id;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'purge', 'family', p_family::text, jsonb_build_object('files', coalesce(array_length(paths, 1), 0)));
  return jsonb_build_object('storage_paths', to_jsonb(paths), 'orphan_user_ids', to_jsonb(orphans));
end $$;

revoke execute on all functions in schema public from public;
grant execute on function
  create_family_account(text),
  create_invitation(uuid, text, text, uuid[], text, text, uuid, jsonb, interval),
  accept_invitation(text), caregiver_guidance(uuid), duplicate_master(uuid), publish_plan(uuid),
  unpublish_plan(uuid), personalize_adaptation(uuid, uuid, text, jsonb, uuid, uuid), review_feedback(text, uuid, text),
  admin_create_family(text, text), assign_staff(uuid, uuid, text), end_staff_assignment(uuid, uuid),
  revoke_caregiver(uuid, uuid), export_family_data(uuid), request_family_deletion(uuid),
  cancel_family_deletion(uuid), purge_family(uuid),
  child_perm(uuid, text), can_view_child_photos(uuid), family_entitlement(uuid, text), can_manage_child(uuid)
  to authenticated;
grant execute on function is_staff(), is_staff_admin(), is_guardian(uuid), is_account_holder(uuid), child_family(uuid),
  consent_granted(uuid, uuid, consent_type), has_family_access(uuid), profile_visible(uuid),
  session_aal(), is_child_guardian(uuid), staff_family(uuid) to authenticated;
