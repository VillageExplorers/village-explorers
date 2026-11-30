-- Directive 006: operational readiness.
--
-- 1. Public inquiries: a burst no longer turns families away. Above 40 an
--    hour, inquiries are still saved but flagged, and the team gets one alert
--    per hour instead of one per inquiry. Only above 300 an hour (clearly an
--    attack) does the database refuse, and the page then offers another way
--    to get in touch.
-- 2. Draft form files: a file replaced before sending is deleted right away
--    (discard_replaced_form_files), and a scheduled or one-click clean-up
--    removes unsent files no draft points to any more
--    (cleanup_abandoned_form_files). Both return storage paths so the server
--    deletes the stored objects after the database change commits.
-- 3. Production guards: sample content and fictional (.invalid) accounts are
--    refused in a database marked "production", and production_readiness()
--    lists anything that would block launch.
-- 4. Content review: form templates carry the same "sample" flag as
--    resources; owners and admins approve, replace or archive samples.
-- 5. Founder onboarding: per-person progress through the optional tour.
-- 6. Found in testing: archiving a library activity hid it from plans
--    already published to families. Those stay readable now.

-- ============ 1. Inquiries ============
create or replace function submit_inquiry(
  p_name text, p_email text, p_children text, p_interests text, p_message text, p_how_heard text, p_consent boolean
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  id uuid;
  ctl constant text := '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]';
  n text := trim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'));
  msg text := trim(regexp_replace(coalesce(p_message, ''), ctl, '', 'g'));
  recent int := (select count(*) from inquiries where created_at > now() - interval '1 hour');
  flag text;
begin
  if not coalesce(p_consent, false) then raise exception 'consent to be contacted is required'; end if;
  -- Hard ceiling: far beyond any real family traffic.
  if recent >= 300 then raise exception 'too many inquiries right now'; end if;
  if n ~* '(https?://|www\.)' then flag := 'The name contains a web address.';
  elsif (select count(*) from regexp_matches(msg, 'https?://|www\.', 'gi')) >= 2 then flag := 'The message contains several links.';
  elsif recent >= 40 then flag := 'Arrived during an unusual burst of inquiries. Check it looks genuine before replying.';
  end if;
  insert into inquiries (parent_name, email, children_summary, interests, message, how_heard, contact_consent, flagged)
  values (n, lower(trim(regexp_replace(coalesce(p_email, ''), '[[:cntrl:][:space:]]', '', 'g'))),
          trim(regexp_replace(coalesce(p_children, ''), ctl, '', 'g')),
          trim(regexp_replace(coalesce(p_interests, ''), ctl, '', 'g')), msg,
          trim(regexp_replace(coalesce(p_how_heard, ''), '[[:cntrl:]]', '', 'g')), true, flag)
  returning inquiries.id into id;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (null, 'insert', 'inquiries', id::text, jsonb_build_object('flagged', flag is not null));
  return id;
end $$;

-- One alert per hour during a burst, instead of one per inquiry.
create or replace function on_inquiry_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.flagged like 'Arrived during an unusual burst%' then
    perform notify_admins('Many inquiries are arriving at once', 'They are saved and flagged. Check them before replying.',
                          '/admin/inquiries', 'inquiry-burst:' || to_char(now(), 'YYYY-MM-DD-HH24'));
  else
    perform notify_admins('New family inquiry' || case when new.flagged is not null then ' (flagged)' else '' end,
                          'Waiting for a reply.', '/admin/inquiries/' || new.id, 'inquiry:' || new.id);
  end if;
  return null;
end $$;

-- ============ 2. Draft form files ============
-- Right after a draft is saved: the uploader's own unsent files on this form
-- that the draft no longer points to (they chose a different file).
create or replace function discard_replaced_form_files(p_request uuid) returns setof text
language plpgsql security definer set search_path = public as $$
declare r form_requests%rowtype; kept jsonb;
begin
  select * into r from form_requests where id = p_request;
  if not found or not can_answer_form(r) then raise exception 'form not found'; end if;
  select answers into kept from form_drafts where request_id = p_request;
  return query
    delete from documents d
    where d.form_request_id = p_request and not d.form_submitted and d.uploaded_by = auth.uid()
      and d.id::text not in (select value from jsonb_each_text(coalesce(kept, '{}'::jsonb)))
    returning d.storage_path;
end $$;

-- Unsent form files no draft points to any more (the form was sent without
-- them, cancelled, reassigned, or the draft was discarded), older than the
-- grace period. Technical staff, owners and admins, or the server itself.
create or replace function cleanup_abandoned_form_files(p_older interval default interval '2 days') returns setof text
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is not null and not (is_technical() or is_staff_admin()) then raise exception 'technical staff only'; end if;
  if p_older < interval '1 hour' then raise exception 'keep at least an hour of grace'; end if;
  return query
    delete from documents d
    where d.form_request_id is not null and not d.form_submitted and d.created_at < now() - p_older
      and not exists (
        select 1 from form_drafts f, jsonb_each_text(f.answers) a
        where f.request_id = d.form_request_id and a.value = d.id::text)
    returning d.storage_path;
  get diagnostics n = row_count;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'cleanup', 'documents', null, jsonb_build_object('abandoned_form_files', n));
end $$;

-- ============ 3/4. Content flags and production guards ============
alter table form_templates add column sample boolean not null default false;

create or replace function refuse_samples_in_production() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.sample and is_production() then
    raise exception 'sample content can''t be added to the production environment';
  end if;
  return new;
end $$;
create trigger no_sample_resources before insert or update on master_resources
  for each row execute function refuse_samples_in_production();
create trigger no_sample_templates before insert or update on form_templates
  for each row execute function refuse_samples_in_production();

-- Fictional accounts use the reserved .invalid domain; production refuses them.
create or replace function refuse_fictional_profiles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_production() and exists (select 1 from auth.users where id = new.id and email ilike '%.invalid') then
    raise exception 'fictional test accounts can''t be added to the production environment';
  end if;
  return new;
end $$;
create trigger no_fictional_profiles before insert on profiles
  for each row execute function refuse_fictional_profiles();

create or replace function approve_form_template(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff_admin() then raise exception 'only an owner or admin can approve content'; end if;
  update form_templates set sample = false where id = p_id;
  if not found then raise exception 'form not found'; end if;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'approve', 'form_templates', p_id::text, '{}'::jsonb);
end $$;

-- Archive every sample that is still waiting for review, in one step.
create or replace function archive_remaining_samples() returns int
language plpgsql security definer set search_path = public as $$
declare a int; b int;
begin
  if not is_staff_admin() then raise exception 'only an owner or admin can do this'; end if;
  update master_resources set status = 'archived', updated_at = now() where sample and status <> 'archived';
  get diagnostics a = row_count;
  update form_templates set status = 'archived' where sample and status <> 'archived';
  get diagnostics b = row_count;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'archive', 'samples', null, jsonb_build_object('resources', a, 'forms', b));
  return a + b;
end $$;

-- What would block launch, as counts. Technical staff, owners and admins.
create or replace function production_readiness() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is not null and not (is_technical() or is_staff_admin()) then raise exception 'admins only (or technical staff)'; end if;
  return jsonb_build_object(
    'production', is_production(),
    'fictional_accounts', (select count(*) from auth.users where email ilike '%.invalid'),
    'sample_resources', (select count(*) from master_resources where sample and status <> 'archived'),
    'sample_forms', (select count(*) from form_templates where sample and status <> 'archived'),
    'unconfirmed_plans', (select count(*) from membership_plans where not confirmed),
    'staff_without_mfa', (select count(*) from staff_members s where s.active and not exists (
        select 1 from ve_auth.mfa_factors f where f.user_id = s.user_id and f.verified_at is not null)),
    'owners', (select count(*) from staff_members where active and role = 'owner'));
end $$;

-- Archiving or unpublishing a library item must not take it out of plans
-- already published to a family: those plans are the family's record.
drop policy masters_read on master_resources;
create policy masters_read on master_resources for select using (
  is_staff() or (status = 'published' and family_resources_allowed()) or master_in_my_plans(id));

-- Technical alerts now point at the technical page, apart from business work.
create or replace function on_support_request() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  for u in select user_id from staff_members where active and (technical or role in ('owner', 'admin')) and user_id <> new.requester_id loop
    perform notify(u, 'admin', 'New support request: ' || left(new.summary, 120), '', '/admin/technical#support', null, null, 'support:' || new.id);
  end loop;
  return null;
end $$;

create or replace function on_audit_recover() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if new.action = 'recover' then
    select coalesce(display_name, 'A team member') into who from profiles where id = new.actor_id;
    perform notify_admins(who || ' used a recovery code', 'Their authenticator was removed and they were signed out on other devices. If this wasn''t them, end their staff access.',
                          '/admin/technical', 'recover:' || new.id, new.actor_id);
  end if;
  return null;
end $$;

-- ============ 5. Founder onboarding ============
create table staff_onboarding (
  user_id uuid not null default auth.uid() references profiles (id) on delete cascade,
  step text not null check (step ~ '^[a-z_]{2,40}$'),
  done_at timestamptz not null default now(),
  primary key (user_id, step)
);
alter table staff_onboarding enable row level security;
alter table staff_onboarding force row level security;
create policy onboarding_own on staff_onboarding for all
  using (user_id = auth.uid()) with check (user_id = auth.uid() and is_staff());

-- ============ Grants ============
grant select, insert, delete on staff_onboarding to authenticated;
revoke all on staff_onboarding from anon;
revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;
grant execute on function
  discard_replaced_form_files(uuid), cleanup_abandoned_form_files(interval), approve_form_template(uuid),
  archive_remaining_samples(), production_readiness()
  to authenticated;
revoke execute on function refuse_samples_in_production(), refuse_fictional_profiles() from public, anon, authenticated;
