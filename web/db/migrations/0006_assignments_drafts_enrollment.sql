-- Communication Center, Forms & Documents and Family Enrollment, second pass.
--
-- 1. Messages: a third audience, "admins", for a private note from a family
--    member to the owners and admins only (not other guardians, caregivers
--    or educators). thread_people() lists who can read a thread right now,
--    so the app can show it.
-- 2. Forms: a form can be assigned to one person (a guardian, or a caregiver
--    of that child); only they answer it. Answers can be saved as a draft,
--    which the team can't see until it's sent. A question can ask for a
--    file; the file is private to the form (the team, the child's or
--    family's guardians and the person answering). Staff can also share a
--    document with one named caregiver.
-- 3. Enrollment: an admin approves an inquiry before the family account is
--    created, and marks it enrolled once the account holder has joined and
--    at least one child has been added.

-- ---------- 1. Messages ----------
alter table message_threads drop constraint message_threads_audience_check;
alter table message_threads add constraint message_threads_audience_check
  check (audience in ('circle', 'private', 'admins'));

-- May this person write to the team about this family or child at all?
create or replace function may_message_about(p_family uuid, p_child uuid, who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when p_child is null then exists (select 1 from family_members where family_id = p_family and user_id = who)
    else exists (select 1 from child_guardians where child_id = p_child and user_id = who and status = 'active')
      or exists (select 1 from child_caregivers where child_id = p_child and user_id = who and status = 'active' and can_message_team)
  end
$$;

create or replace function can_see_thread(t message_threads, who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when t.audience = 'admins' then
      -- the person who wrote it, while they still have access, and the owners and admins
      (t.created_by = who and may_message_about(t.family_id, t.child_id, who))
      or (who = auth.uid() and is_staff_admin())
      or (who <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid) and exists (
            select 1 from staff_members where user_id = who and active and role in ('owner', 'admin')))
    else
      (who = auth.uid() and staff_family(t.family_id))
      or (who <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid) and exists (
            select 1 from staff_assignments a join staff_members s on s.user_id = a.staff_id and s.active
            where a.family_id = t.family_id and a.staff_id = who and a.ended_at is null))
      or (t.child_id is null and exists (select 1 from family_members where family_id = t.family_id and user_id = who))
      or (t.child_id is not null and exists (
            select 1 from child_guardians where child_id = t.child_id and user_id = who and status = 'active'))
      or (t.child_id is not null and (t.audience = 'circle' or t.created_by = who) and exists (
            select 1 from child_caregivers where child_id = t.child_id and user_id = who
            and status = 'active' and can_message_team))
  end
$$;

drop policy threads_close on message_threads;
create policy threads_close on message_threads for update
  using (staff_family(family_id) or (audience = 'admins' and is_staff_admin()))
  with check (staff_family(family_id) or (audience = 'admins' and is_staff_admin()));

-- Everyone who might be able to see a thread; can_see_thread() decides.
create or replace function thread_candidates(t message_threads) returns table (user_id uuid)
language sql stable security definer set search_path = public as $$
  select fm.user_id from family_members fm where fm.family_id = t.family_id
  union select cg.user_id from child_guardians cg where cg.child_id = t.child_id
  union select cc.user_id from child_caregivers cc where cc.child_id = t.child_id
  union select a.staff_id from staff_assignments a where a.family_id = t.family_id
  union select s.user_id from staff_members s where t.audience = 'admins' and s.active and s.role in ('owner', 'admin')
  union select t.created_by
$$;

create or replace function message_recipients(p_thread uuid, p_author uuid) returns table (email text)
language sql stable security definer set search_path = public as $$
  select distinct u.email
  from message_threads t
  cross join lateral thread_candidates(t) p
  join auth.users u on u.id = p.user_id
  where t.id = p_thread and p.user_id <> p_author and can_see_thread(t, p.user_id)
$$;

-- Who can read this thread right now, for the thread page. Names and a role
-- label only; empty unless the caller can see the thread.
create or replace function thread_people(p_thread uuid) returns table (name text, role text, is_me boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(pr.display_name, 'Unnamed member'),
         case
           when s.user_id is not null then case when s.role = 'educator' then 'Village Explorers educator' else 'Village Explorers owner or admin' end
           when exists (select 1 from family_members fm where fm.family_id = t.family_id and fm.user_id = p.user_id)
             or exists (select 1 from child_guardians g where g.child_id = t.child_id and g.user_id = p.user_id and g.status = 'active')
             then 'Parent or guardian'
           else coalesce((select initcap(cc.relationship) from child_caregivers cc
                           where cc.child_id = t.child_id and cc.user_id = p.user_id), 'Caregiver')
         end,
         p.user_id = auth.uid()
  from message_threads t
  cross join lateral thread_candidates(t) p
  left join profiles pr on pr.id = p.user_id
  left join staff_members s on s.user_id = p.user_id and s.active
  where t.id = p_thread and can_see_thread(t, auth.uid()) and can_see_thread(t, p.user_id)
  order by (s.user_id is not null), 1
$$;

-- ---------- 2. Forms & Documents ----------
alter table form_requests add column assignee_id uuid references profiles (id) on delete set null;
alter table form_requests drop constraint form_requests_status_check;
alter table form_requests add constraint form_requests_status_check
  check (status in ('open', 'draft', 'submitted', 'accepted', 'returned', 'cancelled'));

-- File questions.
create or replace function valid_form_fields(f jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(f) = 'array' and jsonb_array_length(f) between 1 and 40 and not exists (
    select 1 from jsonb_array_elements(f) e
    where coalesce(e ->> 'key', '') !~ '^[a-z][a-z0-9_]{0,39}$'
       or length(coalesce(e ->> 'label', '')) not between 2 and 200
       or coalesce(e ->> 'type', '') not in ('text', 'long_text', 'yes_no', 'date', 'file'))
  and (select count(distinct e ->> 'key') = count(*) from jsonb_array_elements(f) e)
$$;

-- Who answers a form: the assigned person while they still have access to
-- the family or child, otherwise the guardians.
create or replace function can_answer_form(r form_requests) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when r.assignee_id is not null then r.assignee_id = auth.uid() and (
      (r.child_id is null and is_guardian(r.family_id))
      or (r.child_id is not null and (is_child_guardian(r.child_id) or exists (
            select 1 from child_caregivers where child_id = r.child_id and user_id = auth.uid() and status = 'active'))))
    else (r.child_id is null and is_guardian(r.family_id)) or (r.child_id is not null and is_child_guardian(r.child_id))
  end
$$;

-- Guardians keep sight of every form for their family or child; an assigned
-- caregiver sees only the forms assigned to them.
create or replace function form_request_visible(r form_requests) returns boolean
language sql stable security definer set search_path = public as $$
  select staff_family(r.family_id)
      or (r.child_id is null and is_guardian(r.family_id))
      or (r.child_id is not null and is_child_guardian(r.child_id))
      or can_answer_form(r)
$$;

drop function send_form(uuid, uuid, uuid, date);
create function send_form(p_template uuid, p_family uuid, p_child uuid, p_due date, p_assignee uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare t form_templates%rowtype; req uuid;
begin
  if not staff_family(p_family) then raise exception 'not assigned to this family'; end if;
  select * into t from form_templates where id = p_template and status = 'published';
  if not found then raise exception 'form is not published'; end if;
  if t.scope = 'child' and (p_child is null or child_family(p_child) is distinct from p_family) then
    raise exception 'choose a child in this family';
  end if;
  if t.scope = 'family' and p_child is not null then raise exception 'this form is for the whole family'; end if;
  if p_assignee is not null and not (
       (p_child is null and exists (select 1 from family_members where family_id = p_family and user_id = p_assignee))
       or (p_child is not null and (
             exists (select 1 from child_guardians where child_id = p_child and user_id = p_assignee and status = 'active')
             or exists (select 1 from child_caregivers where child_id = p_child and user_id = p_assignee and status = 'active')))) then
    raise exception 'that person can''t answer forms for this %', case when p_child is null then 'family' else 'child' end;
  end if;
  insert into form_requests (template_id, template_version, family_id, child_id, title, description, fields,
                             requires_signature, requested_by, due_on, assignee_id)
  values (t.id, t.version, p_family, p_child, t.title, t.description, t.fields, t.requires_signature, auth.uid(), p_due, p_assignee)
  returning id into req;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'send', 'form_request', req::text, p_family,
          jsonb_build_object('title', t.title, 'assigned', p_assignee is not null));
  return req;
end $$;

-- Files attached to a form answer.
alter table documents add column form_request_id uuid references form_requests (id) on delete cascade;
-- A document the team shares with one named caregiver.
alter table documents add column shared_with_user uuid references profiles (id) on delete set null;
create index on documents (form_request_id) where form_request_id is not null;

drop policy docs_read on documents;
create policy docs_read on documents for select using (
  case
    when form_request_id is not null then staff_family(family_id) or exists (
      select 1 from form_requests r where r.id = form_request_id and form_request_visible(r))
    when kind = 'photo' then can_view_child_photos(child_id)
      and (uploaded_by = auth.uid() or staff_family(family_id) or is_child_guardian(child_id) or share_with_caregivers)
    when staff_family(family_id) then true
    when shared_with_user = auth.uid() and child_id is not null and exists (
      select 1 from child_caregivers where child_id = documents.child_id and user_id = auth.uid() and status = 'active') then true
    when child_id is null then is_guardian(family_id)
    else is_child_guardian(child_id) or child_perm(child_id, 'view_documents')
  end);

-- Only the server writes form files, through attach_form_file().
drop policy docs_insert on documents;
create policy docs_insert on documents for insert with check (
  uploaded_by = auth.uid() and form_request_id is null and (
    (kind = 'photo' and child_perm(child_id, 'upload_photos') and consent_granted(family_id, child_id, 'photo_storage'))
    or (kind <> 'photo' and (staff_family(family_id)
        or (child_id is null and is_guardian(family_id))
        or (child_id is not null and is_child_guardian(child_id))))
  ) and (shared_with_user is null or staff_family(family_id)));

create or replace function attach_form_file(p_request uuid, p_id uuid, p_path text, p_filename text, p_type text) returns void
language plpgsql security definer set search_path = public as $$
declare r form_requests%rowtype;
begin
  select * into r from form_requests where id = p_request;
  if not found or not can_answer_form(r) then raise exception 'form not found'; end if;
  if r.status not in ('open', 'draft', 'returned') then raise exception 'this form is not waiting for answers'; end if;
  if (select count(*) from documents where form_request_id = r.id) >= 20 then raise exception 'too many files on this form'; end if;
  if p_type not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp') then raise exception 'file type not allowed'; end if;
  insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by, share_with_caregivers, form_request_id)
  values (p_id, r.family_id, r.child_id, 'family_document', p_path, left(p_filename, 120), p_type, auth.uid(), false, r.id);
end $$;

-- Drafts: one per form, shared by whoever may answer it, never shown to the team.
create table form_drafts (
  request_id uuid primary key references form_requests (id) on delete cascade,
  family_id uuid not null references families (id) on delete cascade,
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  saved_by uuid not null references profiles (id),
  saved_at timestamptz not null default now()
);
alter table form_drafts enable row level security;
alter table form_drafts force row level security;
create policy drafts_read on form_drafts for select using (
  exists (select 1 from form_requests r where r.id = request_id and can_answer_form(r)));

-- Keep only answers to this form's questions, and a file answer only if it is a file on this form.
create or replace function clean_answers(r form_requests, p_answers jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(k, p_answers -> k), '{}'::jsonb)
  from jsonb_array_elements(r.fields) e, lateral (select e ->> 'key' k, e ->> 'type' ty) x
  where p_answers ? k and length(p_answers ->> k) <= 5000
    and (ty <> 'file' or exists (
          select 1 from documents d where d.form_request_id = r.id and d.id::text = p_answers ->> k))
$$;

create or replace function save_form_draft(p_request uuid, p_answers jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare r form_requests%rowtype;
begin
  select * into r from form_requests where id = p_request;
  if not found or not can_answer_form(r) then raise exception 'form not found'; end if;
  if r.status not in ('open', 'draft', 'returned') then raise exception 'this form is not waiting for answers'; end if;
  if jsonb_typeof(p_answers) <> 'object' then raise exception 'answers must be an object'; end if;
  insert into form_drafts (request_id, family_id, answers, saved_by)
  values (r.id, r.family_id, clean_answers(r, p_answers), auth.uid())
  on conflict (request_id) do update set answers = excluded.answers, saved_by = excluded.saved_by, saved_at = now();
  -- "Revision required" stays visible until the family sends the change.
  if r.status = 'open' then update form_requests set status = 'draft' where id = r.id; end if;
end $$;

create or replace function submit_form(p_request uuid, p_answers jsonb, p_signed_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare r form_requests%rowtype; resp uuid; f jsonb; v text; kept jsonb;
begin
  select * into r from form_requests where id = p_request;
  if not found or not can_answer_form(r) then raise exception 'form not found'; end if;
  if r.status not in ('open', 'draft', 'returned') then raise exception 'this form is not waiting for answers'; end if;
  if jsonb_typeof(p_answers) <> 'object' then raise exception 'answers must be an object'; end if;
  kept := clean_answers(r, p_answers);
  for f in select * from jsonb_array_elements(r.fields) loop
    v := kept ->> (f ->> 'key');
    if coalesce((f ->> 'required')::boolean, false) and coalesce(trim(v), '') = '' then
      raise exception 'please answer: %', f ->> 'label';
    end if;
    if p_answers ? (f ->> 'key') and length(p_answers ->> (f ->> 'key')) > 5000 then
      raise exception 'answer is too long: %', f ->> 'label';
    end if;
    if v is not null and v <> '' and f ->> 'type' = 'yes_no' and v not in ('yes', 'no') then
      raise exception 'answer yes or no: %', f ->> 'label';
    end if;
    if v is not null and v <> '' and f ->> 'type' = 'date' and v !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'enter a date: %', f ->> 'label';
    end if;
  end loop;
  if r.requires_signature and length(trim(coalesce(p_signed_name, ''))) < 2 then
    raise exception 'type your full name to sign';
  end if;
  insert into form_responses (request_id, family_id, answers, signed_name, submitted_by)
  values (r.id, r.family_id, kept, nullif(trim(coalesce(p_signed_name, '')), ''), auth.uid())
  returning id into resp;
  update form_requests set status = 'submitted' where id = r.id;
  delete from form_drafts where request_id = r.id;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'submit', 'form_request', r.id::text, r.family_id, jsonb_build_object('title', r.title));
  return resp;
end $$;

-- ---------- 3. Enrollment ----------
alter table inquiries drop constraint inquiries_status_check;
alter table inquiries add constraint inquiries_status_check
  check (status in ('new', 'contacted', 'approved', 'invited', 'enrolled', 'closed'));
alter table inquiries
  add column approved_by uuid references profiles (id) on delete set null,
  add column approved_at timestamptz,
  add column enrolled_at timestamptz;

-- Manual follow-up only; approval, invitation and enrollment have their own steps.
create or replace function update_inquiry(p_id uuid, p_status text, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
declare cur text;
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  select status into cur from inquiries where id = p_id for update;
  if not found then raise exception 'inquiry not found'; end if;
  -- Saving notes leaves the status as it is.
  if p_status is distinct from cur then
    if p_status not in ('new', 'contacted', 'closed') then raise exception 'use the enrollment steps for that status'; end if;
    if cur in ('invited', 'enrolled') and p_status <> 'closed' then raise exception 'this family already has an account'; end if;
  end if;
  update inquiries set status = p_status, notes = coalesce(p_notes, notes), updated_at = now(),
         closed_at = case when p_status = 'closed' then coalesce(closed_at, now()) else null end
  where id = p_id;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'update', 'inquiries', p_id::text, jsonb_build_object('status', p_status));
end $$;

create or replace function approve_inquiry(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cur text;
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  select status into cur from inquiries where id = p_id for update;
  if not found then raise exception 'inquiry not found'; end if;
  if cur not in ('new', 'contacted') then raise exception 'only a new or contacted inquiry can be approved'; end if;
  update inquiries set status = 'approved', approved_by = auth.uid(), approved_at = now(), updated_at = now() where id = p_id;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'approve', 'inquiries', p_id::text, '{}'::jsonb);
end $$;

create or replace function convert_inquiry(p_id uuid, p_family_name text, p_plan text) returns uuid
language plpgsql security definer set search_path = public as $$
declare fam uuid; i inquiries%rowtype;
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  select * into i from inquiries where id = p_id for update;
  if not found then raise exception 'inquiry not found'; end if;
  if i.family_id is not null then raise exception 'this inquiry already has a family'; end if;
  if i.status <> 'approved' then raise exception 'approve the inquiry before creating the family account'; end if;
  fam := admin_create_family(p_family_name, p_plan);
  update inquiries set family_id = fam, status = 'invited', updated_at = now() where id = p_id;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'convert', 'inquiries', p_id::text, fam, '{}'::jsonb);
  return fam;
end $$;

-- Where a converted inquiry's family is in enrollment. Counts only.
create or replace function enrollment_progress(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare i inquiries%rowtype;
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  select * into i from inquiries where id = p_id;
  if not found then raise exception 'inquiry not found'; end if;
  return jsonb_build_object(
    'approved', i.approved_at is not null,
    'family_created', i.family_id is not null,
    'account_holder_joined', i.family_id is not null and exists (
      select 1 from family_members where family_id = i.family_id and role = 'account_holder'),
    'invitation_pending', i.family_id is not null and exists (
      select 1 from invitations where family_id = i.family_id and kind = 'account_holder'
      and accepted_at is null and revoked_at is null and expires_at > now()),
    'children', (select count(*) from children where family_id = i.family_id),
    'children_without_guardian', (select count(*) from children c where c.family_id = i.family_id and not exists (
        select 1 from child_guardians g where g.child_id = c.id and g.status = 'active')),
    'profiles_started', (select count(*) from learning_profiles lp join children c on c.id = lp.child_id
                         where c.family_id = i.family_id
                           and (cardinality(lp.interests) + cardinality(lp.goals) + cardinality(lp.preferences)) > 0),
    'caregivers', (select count(*) from child_caregivers cc join children c on c.id = cc.child_id
                   where c.family_id = i.family_id and cc.status = 'active'),
    'caregiver_invitations', (select count(*) from invitations
                              where family_id = i.family_id and kind = 'caregiver' and accepted_at is null
                              and revoked_at is null and expires_at > now()));
end $$;

create or replace function complete_enrollment(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare i inquiries%rowtype;
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  select * into i from inquiries where id = p_id for update;
  if not found then raise exception 'inquiry not found'; end if;
  if i.status <> 'invited' or i.family_id is null then raise exception 'create the family account first'; end if;
  if not exists (select 1 from family_members where family_id = i.family_id and role = 'account_holder') then
    raise exception 'the account holder hasn''t accepted their invitation yet';
  end if;
  if not exists (select 1 from children where family_id = i.family_id) then raise exception 'add at least one child first'; end if;
  if exists (select 1 from children c where c.family_id = i.family_id and not exists (
               select 1 from child_guardians g where g.child_id = c.id and g.status = 'active')) then
    raise exception 'every child needs a parent or guardian on the account';
  end if;
  update inquiries set status = 'enrolled', enrolled_at = now(), updated_at = now() where id = p_id;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'enroll', 'inquiries', p_id::text, i.family_id, '{}'::jsonb);
end $$;

-- ---------- Operations: drafts and enrollments in the counts ----------
create or replace function ops_summary() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  select jsonb_build_object(
    'families', (select count(*) from families),
    'families_active', (select count(*) from family_memberships where status in ('active', 'trialing')),
    'children', (select count(*) from children),
    'adults', (select count(distinct user_id) from (
        select user_id from family_members union select user_id from child_caregivers where status = 'active') a),
    'staff', (select count(*) from staff_members where active),
    'staff_without_mfa', (select count(*) from staff_members s where s.active and not exists (
        select 1 from ve_auth.mfa_factors f where f.user_id = s.user_id and f.verified_at is not null)),
    'signed_in_7d', (select count(distinct user_id) from ve_auth.sessions where last_seen_at > now() - interval '7 days'),
    'signed_in_30d', (select count(distinct user_id) from ve_auth.sessions where last_seen_at > now() - interval '30 days'),
    'sign_ins_by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'count', n) order by d), '[]'::jsonb)
        from (select gs d, (select count(*) from ve_auth.sessions s where s.created_at::date = gs::date) n
              from generate_series(current_date - 13, current_date, interval '1 day') gs) x),
    'activities_completed_7d', (select count(*) from activity_completions where completed_at > now() - interval '7 days'),
    'observations_7d', (select count(*) from observations where created_at > now() - interval '7 days'),
    'checkins_7d', (select count(*) from weekly_checkins where created_at > now() - interval '7 days'),
    'messages_7d', (select count(*) from messages where created_at > now() - interval '7 days'),
    'feedback_waiting', (select count(*) from observations where reviewed_at is null)
                      + (select count(*) from weekly_checkins where reviewed_at is null),
    'forms_open', (select count(*) from form_requests where status in ('open', 'draft', 'returned')),
    'forms_to_review', (select count(*) from form_requests where status = 'submitted'),
    'inquiries_new', (select count(*) from inquiries where status = 'new'),
    'inquiries_open', (select count(*) from inquiries where status in ('new', 'contacted', 'approved', 'invited')),
    'enrollments_in_progress', (select count(*) from inquiries where status in ('approved', 'invited')),
    'invitations_pending', (select count(*) from invitations where accepted_at is null and revoked_at is null and expires_at > now()),
    'deletions_pending', (select count(*) from deletion_requests where completed_at is null and canceled_at is null),
    'plans_published_this_week', (select count(*) from weekly_plans where status = 'published'
        and week_start >= date_trunc('week', current_date)::date)
  ) into out;
  return out;
end $$;

-- ---------- Grants ----------
-- New functions default to EXECUTE for PUBLIC; take that away first (as 0005 does),
-- then grant only what "authenticated" needs.
revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;
grant select, insert, update, delete on form_drafts to authenticated;
revoke all on form_drafts from anon;
grant execute on function
  may_message_about(uuid, uuid, uuid), can_see_thread(message_threads, uuid), thread_people(uuid),
  valid_form_fields(jsonb), can_answer_form(form_requests), form_request_visible(form_requests),
  send_form(uuid, uuid, uuid, date, uuid), attach_form_file(uuid, uuid, text, text, text),
  clean_answers(form_requests, jsonb), save_form_draft(uuid, jsonb), submit_form(uuid, jsonb, text),
  update_inquiry(uuid, text, text), approve_inquiry(uuid), convert_inquiry(uuid, text, text),
  enrollment_progress(uuid), complete_enrollment(uuid)
  to authenticated;
-- Server-only: the candidate list and the email list.
revoke execute on function thread_candidates(message_threads), message_recipients(uuid, uuid) from public, anon, authenticated;
