-- Access control, enforced inside the database.
--
-- Every table has row-level security on. The app connects as the
-- "authenticated" role with the signed-in user's id in request.jwt.claims,
-- so even a bug in a page or API route cannot read another family's rows.
-- Helper functions are SECURITY DEFINER so policies can look up membership
-- tables without recursing through their own policies.

-- ---------- Helpers ----------
create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff_members where user_id = auth.uid() and active)
$$;

create or replace function is_staff_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff_members where user_id = auth.uid() and active and role in ('owner', 'admin'))
$$;

create or replace function is_guardian(fam uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members where family_id = fam and user_id = auth.uid())
$$;

create or replace function is_account_holder(fam uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_members where family_id = fam and user_id = auth.uid() and role = 'account_holder')
$$;

create or replace function child_family(child uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select family_id from children where id = child
$$;

-- Latest consent decision of a type for a child (or family-wide when child is null).
create or replace function consent_granted(fam uuid, child uuid, t consent_type) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select granted from consent_records
    where family_id = fam and type = t and (child_id = child or child_id is null)
    order by recorded_at desc, (child_id is null) asc
    limit 1
  ), false)
$$;

-- The single permission check. perm is one of:
-- access, view_plan, log_observations, view_photos, upload_photos,
-- view_support_needs, view_documents, message_team.
create or replace function child_perm(child uuid, perm text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  fam uuid := child_family(child);
  link child_caregivers%rowtype;
begin
  if fam is null or auth.uid() is null then return false; end if;
  if is_staff() or is_guardian(fam) then return true; end if;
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

-- Photos need the permission AND current consent. Caregivers outside the
-- guardians also need the family's consent to share photos with caregivers.
create or replace function can_view_child_photos(child uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare fam uuid := child_family(child);
begin
  if not child_perm(child, 'view_photos') then return false; end if;
  if not consent_granted(fam, child, 'photo_storage') then return false; end if;
  if is_staff() or is_guardian(fam) then return true; end if;
  return consent_granted(fam, child, 'photo_sharing_with_caregivers');
end $$;

create or replace function has_family_access(fam uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff() or is_guardian(fam) or exists (
    select 1 from child_caregivers cc join children c on c.id = cc.child_id
    where c.family_id = fam and cc.user_id = auth.uid() and cc.status = 'active'
  )
$$;

-- Adults may see the names of people who share a family with them.
create or replace function profile_visible(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select target = auth.uid() or is_staff()
    or exists (select 1 from staff_members s where s.user_id = target and s.active)
    or exists (
      select 1 from children c
      where (is_guardian(c.family_id) or exists (select 1 from child_caregivers me where me.child_id = c.id and me.user_id = auth.uid() and me.status = 'active'))
        and (
          exists (select 1 from family_members fm where fm.family_id = c.family_id and fm.user_id = target)
          or exists (select 1 from child_caregivers cc where cc.child_id = c.id and cc.user_id = target and cc.status = 'active')
        )
    )
$$;

-- Entitlements come from the family's current membership plan.
create or replace function family_entitlement(fam uuid, key text) returns jsonb
language sql stable security definer set search_path = public as $$
  select p.entitlements -> key
  from family_memberships m join membership_plans p on p.code = m.plan_code
  where m.family_id = fam and m.status in ('trialing', 'active')
$$;

-- ---------- Entitlement enforcement ----------
create or replace function enforce_child_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare lim jsonb := family_entitlement(new.family_id, 'max_children');
begin
  if not exists (select 1 from family_memberships where family_id = new.family_id and status in ('trialing', 'active')) then
    raise exception 'membership required to add a child' using errcode = 'P0001';
  end if;
  if lim is not null and jsonb_typeof(lim) = 'number'
     and (select count(*) from children where family_id = new.family_id) >= lim::int then
    raise exception 'membership allows % children', lim using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger children_limit before insert on children for each row execute function enforce_child_limit();

create or replace function enforce_caregiver_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  fam uuid := child_family(new.child_id);
  lim jsonb := family_entitlement(fam, 'max_caregivers');
begin
  if new.status = 'active' and lim is not null and jsonb_typeof(lim) = 'number'
     and (select count(distinct cc.user_id) from child_caregivers cc join children c on c.id = cc.child_id
          where c.family_id = fam and cc.status = 'active' and cc.user_id <> new.user_id) >= lim::int then
    raise exception 'membership allows % caregivers', lim using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger caregiver_limit before insert or update on child_caregivers for each row execute function enforce_caregiver_limit();

-- ---------- Audit history ----------
create or replace function audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
  fam uuid;
begin
  fam := coalesce(
    (rec ->> 'family_id')::uuid,
    case when rec ? 'child_id' then child_family((rec ->> 'child_id')::uuid) end
  );
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, coalesce(rec ->> 'id', rec ->> 'child_id', rec ->> 'family_id'), fam,
          case when tg_op = 'UPDATE' then jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new)) else rec end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['family_members', 'children', 'child_caregivers', 'child_support_needs', 'invitations',
                           'documents', 'consent_records', 'family_memberships', 'weekly_plans', 'staff_members'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on %1$I for each row execute function audit_row()', t);
  end loop;
end $$;

-- The audit log is append-only for everyone, including admins.
create or replace function audit_log_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end $$;
create trigger audit_log_no_update before update or delete on audit_log for each row execute function audit_log_immutable();

-- Consent records are append-only too: withdraw by inserting granted = false.
create trigger consent_no_update before update or delete on consent_records for each row execute function audit_log_immutable();

-- ---------- Row-level security ----------
do $$
declare t text;
begin
  foreach t in array array['profiles', 'staff_members', 'families', 'households', 'family_members', 'children',
    'child_caregivers', 'invitations', 'invitation_children', 'learning_profiles', 'child_support_needs',
    'master_resources', 'resource_adaptations', 'weekly_plans', 'plan_items', 'observations', 'documents',
    'message_threads', 'messages', 'membership_plans', 'family_memberships', 'consent_records', 'audit_log'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
  end loop;
end $$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on all tables in schema public from anon;

-- profiles
create policy profiles_read on profiles for select using (profile_visible(id));
create policy profiles_update_own on profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- staff
create policy staff_read on staff_members for select using (user_id = auth.uid() or is_staff());
create policy staff_manage on staff_members for all using (is_staff_admin()) with check (is_staff_admin());

-- families and households
create policy families_read on families for select using (has_family_access(id));
create policy families_update on families for update using (is_account_holder(id) or is_staff_admin()) with check (is_account_holder(id) or is_staff_admin());
create policy households_read on households for select using (has_family_access(family_id));
create policy households_write on households for all using (is_account_holder(family_id) or is_staff()) with check (is_account_holder(family_id) or is_staff());

-- guardians
create policy members_read on family_members for select using (is_guardian(family_id) or is_staff() or user_id = auth.uid());
create policy members_manage on family_members for all using (is_account_holder(family_id) or is_staff_admin()) with check (is_account_holder(family_id) or is_staff_admin());

-- children
create policy children_read on children for select using (child_perm(id, 'access'));
create policy children_insert on children for insert with check (is_guardian(family_id) or is_staff());
create policy children_update on children for update using (is_guardian(family_id) or is_staff()) with check (is_guardian(family_id) or is_staff());
create policy children_delete on children for delete using (is_account_holder(family_id) or is_staff_admin());

-- caregiver links: only the account holder (or staff) changes permissions;
-- a caregiver can read their own link but never edit it.
create policy caregivers_read on child_caregivers for select using (user_id = auth.uid() or is_guardian(child_family(child_id)) or is_staff());
create policy caregivers_manage on child_caregivers for all
  using (is_account_holder(child_family(child_id)) or is_staff_admin())
  with check (is_account_holder(child_family(child_id)) or is_staff_admin());

-- invitations: created and accepted only through the functions below
create policy invitations_read on invitations for select using (is_guardian(family_id) or is_staff());
create policy invitations_revoke on invitations for update using (is_account_holder(family_id) or is_staff_admin()) with check (is_account_holder(family_id) or is_staff_admin());
create policy invitation_children_read on invitation_children for select
  using (exists (select 1 from invitations i where i.id = invitation_id and (is_guardian(i.family_id) or is_staff())));

-- My Explorer
create policy profile_read on learning_profiles for select using (child_perm(child_id, 'view_plan'));
create policy profile_write on learning_profiles for all
  using (is_guardian(child_family(child_id)) or is_staff()) with check (is_guardian(child_family(child_id)) or is_staff());
create policy support_read on child_support_needs for select using (child_perm(child_id, 'view_support_needs'));
create policy support_write on child_support_needs for all
  using (is_guardian(child_family(child_id)) or is_staff()) with check (is_guardian(child_family(child_id)) or is_staff());

-- library: families only ever see published content
create policy masters_read on master_resources for select using (is_staff() or status = 'published');
create policy masters_write on master_resources for all using (is_staff()) with check (is_staff());
create policy adaptations_read on resource_adaptations for select using (is_staff() or status = 'published');
create policy adaptations_write on resource_adaptations for all using (is_staff()) with check (is_staff());

-- weekly plans: drafts are staff-only
create policy plans_read on weekly_plans for select using (is_staff() or (status = 'published' and child_perm(child_id, 'view_plan')));
create policy plans_write on weekly_plans for all using (is_staff()) with check (is_staff());
create policy items_read on plan_items for select using (exists (
  select 1 from weekly_plans p where p.id = plan_id and (is_staff() or (p.status = 'published' and child_perm(p.child_id, 'view_plan')))));
create policy items_write on plan_items for all using (is_staff()) with check (is_staff());

-- observations
create policy obs_read on observations for select using (
  author_id = auth.uid() or is_staff() or is_guardian(child_family(child_id)) or child_perm(child_id, 'log_observations'));
create policy obs_insert on observations for insert with check (author_id = auth.uid() and child_perm(child_id, 'log_observations'));
create policy obs_update_own on observations for update using (author_id = auth.uid()) with check (author_id = auth.uid() and child_perm(child_id, 'log_observations'));
create policy obs_delete on observations for delete using (author_id = auth.uid() or is_guardian(child_family(child_id)) or is_staff_admin());

-- documents and photos
create policy docs_read on documents for select using (
  case
    when kind = 'photo' then can_view_child_photos(child_id)
      and (uploaded_by = auth.uid() or is_staff() or is_guardian(family_id) or share_with_caregivers)
    when is_staff() or is_guardian(family_id) then true
    when child_id is not null then child_perm(child_id, 'view_documents')
    else false
  end);
create policy docs_insert on documents for insert with check (
  uploaded_by = auth.uid() and (
    (kind = 'photo' and child_perm(child_id, 'upload_photos') and consent_granted(family_id, child_id, 'photo_storage'))
    or (kind <> 'photo' and (is_guardian(family_id) or is_staff()))
  ));
-- Guardians and staff can remove any family file; anyone can remove a photo they uploaded.
create policy docs_delete on documents for delete using (is_guardian(family_id) or is_staff_admin() or (kind = 'photo' and uploaded_by = auth.uid()));

-- messages
create policy threads_read on message_threads for select using (
  is_staff() or is_guardian(family_id) or (child_id is not null and child_perm(child_id, 'message_team')));
create policy threads_insert on message_threads for insert with check (
  created_by = auth.uid() and (is_staff() or is_guardian(family_id) or (child_id is not null and child_perm(child_id, 'message_team'))));
create policy messages_read on messages for select using (exists (select 1 from message_threads t where t.id = thread_id));
create policy messages_insert on messages for insert with check (
  author_id = auth.uid() and exists (select 1 from message_threads t where t.id = thread_id));

-- memberships: changed by staff or by the payment provider's webhook (service role)
create policy plans_catalog_read on membership_plans for select using (auth.uid() is not null);
create policy plans_catalog_write on membership_plans for all using (is_staff_admin()) with check (is_staff_admin());
create policy membership_read on family_memberships for select using (is_guardian(family_id) or is_staff());
create policy membership_write on family_memberships for all using (is_staff_admin()) with check (is_staff_admin());

-- consent: guardians record it for their own family; nobody edits history
create policy consent_read on consent_records for select using (is_guardian(family_id) or is_staff());
create policy consent_insert on consent_records for insert with check (recorded_by = auth.uid() and is_guardian(family_id));

-- audit: staff read only; rows arrive through triggers
create policy audit_read on audit_log for select using (is_staff());

-- ---------- Functions the app calls ----------

-- Enrollment: the signed-in adult creates a family and becomes its account holder.
create or replace function create_family_account(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare fam uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into families (name) values (p_name) returning id into fam;
  insert into family_members (family_id, user_id, role) values (fam, auth.uid(), 'account_holder');
  return fam;
end $$;

-- Invite a co-guardian or caregiver. The server generates a random token,
-- emails it, and passes it here once; only its hash is stored.
create or replace function create_invitation(
  p_family uuid, p_email text, p_kind text, p_child_ids uuid[], p_token text,
  p_relationship text default null, p_household uuid default null,
  p_permissions jsonb default '{}'::jsonb, p_ttl interval default interval '7 days'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv uuid;
begin
  if not (is_account_holder(p_family) or is_staff_admin()) then raise exception 'only the account holder can invite'; end if;
  if length(p_token) < 32 then raise exception 'token too short'; end if;
  if exists (select 1 from unnest(p_child_ids) c where child_family(c) is distinct from p_family) then
    raise exception 'child is not in this family';
  end if;
  if p_kind = 'caregiver' and coalesce(array_length(p_child_ids, 1), 0) = 0 then
    raise exception 'a caregiver invitation needs at least one child';
  end if;
  insert into invitations (family_id, email, kind, relationship, household_id, permissions, token_hash, expires_at, created_by)
  values (p_family, lower(p_email), p_kind, p_relationship, p_household, p_permissions,
          encode(sha256(convert_to(p_token, 'UTF8')), 'hex'), now() + p_ttl, auth.uid())
  returning id into inv;
  insert into invitation_children (invitation_id, child_id) select inv, unnest(p_child_ids);
  return inv;
end $$;

-- Accept an invitation. The signed-in user's email must match the invited email.
create or replace function accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  inv invitations%rowtype;
  me_email text;
  p jsonb;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into inv from invitations
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  for update;
  if not found or inv.revoked_at is not null or inv.accepted_at is not null or inv.expires_at < now() then
    raise exception 'invitation is not valid';
  end if;
  select lower(email) into me_email from auth.users where id = auth.uid();
  if me_email is distinct from inv.email then raise exception 'invitation was sent to a different email'; end if;

  if inv.kind = 'co_guardian' then
    insert into family_members (family_id, user_id, role, household_id)
    values (inv.family_id, auth.uid(), 'co_guardian', inv.household_id)
    on conflict (family_id, user_id) do nothing;
  else
    p := inv.permissions;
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

-- What a caregiver without full support-needs access is allowed to know.
create or replace function caregiver_guidance(p_child uuid) returns text
language sql stable security definer set search_path = public as $$
  select caregiver_guidance from child_support_needs where child_id = p_child and child_perm(p_child, 'view_plan')
$$;

-- Library: copy a master (and its adaptations) as a new draft to personalise.
create or replace function duplicate_master(p_master uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare copy_id uuid;
begin
  if not is_staff() then raise exception 'staff only'; end if;
  insert into master_resources (kind, title, theme, age_min, age_max, minutes, body, status, duplicated_from, created_by)
  select kind, title || ' (copy)', theme, age_min, age_max, minutes, body, 'draft', id, auth.uid()
  from master_resources where id = p_master returning id into copy_id;
  if copy_id is null then raise exception 'master not found'; end if;
  insert into resource_adaptations (master_id, label, changes, status, created_by)
  select copy_id, label, changes, 'draft', auth.uid() from resource_adaptations where master_id = p_master;
  return copy_id;
end $$;

create or replace function publish_plan(p_plan uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'staff only'; end if;
  update weekly_plans set status = 'published', published_at = now() where id = p_plan;
end $$;

revoke execute on all functions in schema public from public;
grant execute on function create_family_account(text), create_invitation(uuid, text, text, uuid[], text, text, uuid, jsonb, interval),
  accept_invitation(text), caregiver_guidance(uuid), duplicate_master(uuid), publish_plan(uuid),
  child_perm(uuid, text), can_view_child_photos(uuid), family_entitlement(uuid, text)
  to authenticated;
-- Policies call these helpers as the querying role, so it needs execute.
grant execute on function is_staff(), is_staff_admin(), is_guardian(uuid), is_account_holder(uuid), child_family(uuid),
  consent_granted(uuid, uuid, consent_type), has_family_access(uuid), profile_visible(uuid) to authenticated;
