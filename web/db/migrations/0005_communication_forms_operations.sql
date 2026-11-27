-- Communication, Forms & Documents, the family inquiry workflow, and the
-- operations view for the founders.
--
-- 1. Messages: every thread belongs to a family (and usually a child). A
--    thread is either for the child's whole circle (guardians, caregivers
--    who may message the team, and the assigned team) or private (the
--    person who started it, the child's guardians and the team). Access is
--    re-checked on every query, so revoking a caregiver hides the thread at
--    once. Messages can't be edited or deleted.
-- 2. Forms: the team builds form templates, then sends a form to a family or
--    a child. The request keeps a copy of the questions as they were sent.
--    Answers are append-only; only guardians answer, only the assigned team
--    reviews. Caregivers never see forms.
-- 3. Inquiries from the public website are stored for owners and admins only.
-- 4. Operations: operating costs, and summary functions that return counts
--    only, never names or children's records.
-- 5. The anonymous role can't read any table or run any function.

-- ---------- 1. Messages ----------
alter table message_threads
  add column audience text not null default 'circle' check (audience in ('circle', 'private')),
  add column last_message_at timestamptz not null default now(),
  add column closed_at timestamptz;
alter table messages add constraint messages_body_length check (length(body) between 1 and 5000);
alter table message_threads add constraint threads_subject_length check (length(subject) between 2 and 120);
create index on message_threads (family_id, last_message_at desc);
create index on messages (thread_id, created_at);

create table message_reads (
  thread_id uuid not null references message_threads (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);

-- Who may see a thread right now. One function, used by the policies and by
-- the notification query, so the two can't drift.
create or replace function can_see_thread(t message_threads, who uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select
    -- the team assigned to the family (staff_family checks aal2 for the current user only)
    (who = auth.uid() and staff_family(t.family_id))
    or (who <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid) and exists (
          select 1 from staff_assignments a join staff_members s on s.user_id = a.staff_id and s.active
          where a.family_id = t.family_id and a.staff_id = who and a.ended_at is null))
    -- guardians: of the child, or of the family for family-wide threads
    or (t.child_id is null and exists (select 1 from family_members where family_id = t.family_id and user_id = who))
    or (t.child_id is not null and exists (
          select 1 from child_guardians where child_id = t.child_id and user_id = who and status = 'active'))
    -- caregivers who may message the team: every circle thread, and private threads they started
    or (t.child_id is not null and (t.audience = 'circle' or t.created_by = who) and exists (
          select 1 from child_caregivers where child_id = t.child_id and user_id = who
          and status = 'active' and can_message_team))
$$;

drop policy threads_read on message_threads;
drop policy threads_insert on message_threads;
drop policy messages_read on messages;
drop policy messages_insert on messages;

create policy threads_read on message_threads for select using (can_see_thread(message_threads, auth.uid()));
create policy threads_insert on message_threads for insert with check (
  created_by = auth.uid() and closed_at is null and can_see_thread(message_threads, auth.uid()));
create policy threads_close on message_threads for update
  using (staff_family(family_id)) with check (staff_family(family_id));
create policy messages_read on messages for select using (exists (select 1 from message_threads t where t.id = thread_id));
create policy messages_insert on messages for insert with check (
  author_id = auth.uid() and exists (select 1 from message_threads t where t.id = thread_id and t.closed_at is null));

create policy reads_own on message_reads for all
  using (user_id = auth.uid() and exists (select 1 from message_threads t where t.id = thread_id))
  with check (user_id = auth.uid() and exists (select 1 from message_threads t where t.id = thread_id));

create or replace function touch_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update message_threads set last_message_at = new.created_at where id = new.thread_id;
  insert into message_reads (thread_id, user_id, last_read_at) values (new.thread_id, new.author_id, new.created_at)
  on conflict (thread_id, user_id) do update set last_read_at = excluded.last_read_at;
  return new;
end $$;
create trigger messages_touch after insert on messages for each row execute function touch_thread();

create or replace function messages_immutable() returns trigger
language plpgsql as $$
declare purging text := current_setting('ve.purging', true);
begin
  if tg_op = 'DELETE' and purging is not null and purging <> '' then return old; end if;
  raise exception 'messages cannot be edited or deleted';
end $$;
create trigger messages_no_update before update or delete on messages for each row execute function messages_immutable();

-- Email addresses to notify about a new message: everyone who can see the
-- thread except the author. Called by the server after the message commits.
-- Not granted to "authenticated".
create or replace function message_recipients(p_thread uuid, p_author uuid) returns table (email text)
language sql stable security definer set search_path = public as $$
  select distinct u.email
  from message_threads t
  cross join lateral (
    select fm.user_id from family_members fm where fm.family_id = t.family_id
    union select cg.user_id from child_guardians cg where cg.child_id = t.child_id
    union select cc.user_id from child_caregivers cc where cc.child_id = t.child_id
    union select a.staff_id from staff_assignments a where a.family_id = t.family_id
  ) p
  join auth.users u on u.id = p.user_id
  where t.id = p_thread and p.user_id <> p_author and can_see_thread(t, p.user_id)
$$;

-- ---------- 2. Forms & Documents ----------
create table form_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 3 and 120),
  description text not null default '',
  scope text not null check (scope in ('family', 'child')),
  -- [{ "key": "allergies", "label": "Allergies", "type": "text|long_text|yes_no|date", "required": true }]
  fields jsonb not null check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) between 1 and 40),
  requires_signature boolean not null default false,
  status publish_status not null default 'draft',
  version int not null default 1,
  created_by uuid references profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table form_requests (
  id uuid primary key default gen_random_uuid(),
  template_id uuid references form_templates (id) on delete set null,
  template_version int not null,
  family_id uuid not null references families (id) on delete cascade,
  child_id uuid references children (id) on delete cascade,
  -- A copy of the form as it was sent, so later template edits don't change it.
  title text not null,
  description text not null,
  fields jsonb not null,
  requires_signature boolean not null,
  requested_by uuid not null references profiles (id),
  requested_at timestamptz not null default now(),
  due_on date,
  status text not null default 'open' check (status in ('open', 'submitted', 'accepted', 'returned', 'cancelled')),
  reviewed_by uuid references profiles (id),
  reviewed_at timestamptz,
  review_note text
);
create index on form_requests (family_id, status);

create table form_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references form_requests (id) on delete cascade,
  family_id uuid not null references families (id) on delete cascade,
  answers jsonb not null,
  signed_name text,
  submitted_by uuid not null references profiles (id),
  submitted_at timestamptz not null default now()
);
create index on form_responses (request_id, submitted_at desc);

create or replace function form_request_visible(r form_requests) returns boolean
language sql stable security definer set search_path = public as $$
  select staff_family(r.family_id)
      or (r.child_id is null and is_guardian(r.family_id))
      or (r.child_id is not null and is_child_guardian(r.child_id))
$$;

create policy templates_read on form_templates for select using (is_staff());
create policy templates_write on form_templates for insert with check (is_staff_admin() and created_by = auth.uid());
create policy templates_update on form_templates for update using (is_staff_admin()) with check (is_staff_admin());
create policy form_requests_read on form_requests for select using (form_request_visible(form_requests));
create policy form_responses_read on form_responses for select using (
  exists (select 1 from form_requests r where r.id = request_id));

create or replace function responses_guard() returns trigger
language plpgsql as $$
declare purging text := current_setting('ve.purging', true);
begin
  if tg_op = 'DELETE' and purging is not null and purging <> '' and old.family_id::text = purging then return old; end if;
  raise exception 'form answers are append-only';
end $$;
create trigger form_responses_no_update before update or delete on form_responses
  for each row execute function responses_guard();

create or replace function valid_form_fields(f jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(f) = 'array' and jsonb_array_length(f) between 1 and 40 and not exists (
    select 1 from jsonb_array_elements(f) e
    where coalesce(e ->> 'key', '') !~ '^[a-z][a-z0-9_]{0,39}$'
       or length(coalesce(e ->> 'label', '')) not between 2 and 200
       or coalesce(e ->> 'type', '') not in ('text', 'long_text', 'yes_no', 'date'))
  and (select count(distinct e ->> 'key') = count(*) from jsonb_array_elements(f) e)
$$;
alter table form_templates add constraint form_fields_valid check (valid_form_fields(fields));

create or replace function send_form(p_template uuid, p_family uuid, p_child uuid, p_due date) returns uuid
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
  insert into form_requests (template_id, template_version, family_id, child_id, title, description, fields,
                             requires_signature, requested_by, due_on)
  values (t.id, t.version, p_family, p_child, t.title, t.description, t.fields, t.requires_signature, auth.uid(), p_due)
  returning id into req;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'send', 'form_request', req::text, p_family, jsonb_build_object('title', t.title));
  return req;
end $$;

create or replace function submit_form(p_request uuid, p_answers jsonb, p_signed_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare r form_requests%rowtype; resp uuid; f jsonb; v text;
begin
  select * into r from form_requests where id = p_request;
  if not found or not ((r.child_id is null and is_guardian(r.family_id))
                       or (r.child_id is not null and is_child_guardian(r.child_id))) then
    raise exception 'form not found';
  end if;
  if r.status not in ('open', 'returned') then raise exception 'this form is not waiting for answers'; end if;
  if jsonb_typeof(p_answers) <> 'object' then raise exception 'answers must be an object'; end if;
  for f in select * from jsonb_array_elements(r.fields) loop
    v := p_answers ->> (f ->> 'key');
    if coalesce((f ->> 'required')::boolean, false) and coalesce(trim(v), '') = '' then
      raise exception 'please answer: %', f ->> 'label';
    end if;
    if v is not null and length(v) > 5000 then raise exception 'answer is too long: %', f ->> 'label'; end if;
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
  -- Only keep answers to questions on this form.
  insert into form_responses (request_id, family_id, answers, signed_name, submitted_by)
  values (r.id, r.family_id,
          (select coalesce(jsonb_object_agg(k, p_answers -> k), '{}'::jsonb)
             from jsonb_array_elements(r.fields) e, lateral (select e ->> 'key' k) x where p_answers ? k),
          nullif(trim(coalesce(p_signed_name, '')), ''), auth.uid())
  returning id into resp;
  update form_requests set status = 'submitted' where id = r.id;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'submit', 'form_request', r.id::text, r.family_id, jsonb_build_object('title', r.title));
  return resp;
end $$;

create or replace function review_form(p_request uuid, p_decision text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare r form_requests%rowtype;
begin
  select * into r from form_requests where id = p_request;
  if not found or not staff_family(r.family_id) then raise exception 'form not found'; end if;
  if p_decision not in ('accepted', 'returned', 'cancelled') then raise exception 'unknown decision'; end if;
  if p_decision in ('accepted', 'returned') and r.status <> 'submitted' then raise exception 'nothing to review yet'; end if;
  if p_decision = 'returned' and length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'say what needs changing';
  end if;
  update form_requests set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(),
         review_note = nullif(trim(coalesce(p_note, '')), '')
  where id = r.id;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), p_decision, 'form_request', r.id::text, r.family_id, jsonb_build_object('title', r.title));
end $$;

-- Documents: record who downloads family files (not photos, which are viewed often).
create or replace function log_document_access(p_doc uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d documents%rowtype;
begin
  select * into d from documents where id = p_doc;
  if not found or d.kind = 'photo' then return; end if;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'download', 'documents', d.id::text, d.family_id, jsonb_build_object('filename', d.filename));
end $$;

-- ---------- 3. Family inquiries ----------
create table inquiries (
  id uuid primary key default gen_random_uuid(),
  parent_name text not null check (length(parent_name) between 2 and 120),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  children_summary text not null default '' check (length(children_summary) <= 500),
  interests text not null default '' check (length(interests) <= 500),
  message text not null default '' check (length(message) <= 3000),
  how_heard text not null default '' check (length(how_heard) <= 200),
  contact_consent boolean not null check (contact_consent),
  status text not null default 'new' check (status in ('new', 'contacted', 'invited', 'closed')),
  notes text not null default '' check (length(notes) <= 5000),
  family_id uuid references families (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);
create index on inquiries (status, created_at desc);

create policy inquiries_read on inquiries for select using (is_staff_admin());

-- Called by the website's server only (no grant to "authenticated" or "anon").
create or replace function submit_inquiry(
  p_name text, p_email text, p_children text, p_interests text, p_message text, p_how_heard text, p_consent boolean
) returns uuid
language plpgsql security definer set search_path = public as $$
declare id uuid;
begin
  if not coalesce(p_consent, false) then raise exception 'consent to be contacted is required'; end if;
  insert into inquiries (parent_name, email, children_summary, interests, message, how_heard, contact_consent)
  values (trim(p_name), lower(trim(p_email)), trim(coalesce(p_children, '')), trim(coalesce(p_interests, '')),
          trim(coalesce(p_message, '')), trim(coalesce(p_how_heard, '')), true)
  returning inquiries.id into id;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (null, 'insert', 'inquiries', id::text, '{}'::jsonb);
  return id;
end $$;

create or replace function update_inquiry(p_id uuid, p_status text, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  if p_status not in ('new', 'contacted', 'invited', 'closed') then raise exception 'unknown status'; end if;
  update inquiries set status = p_status, notes = coalesce(p_notes, notes), updated_at = now(),
         closed_at = case when p_status = 'closed' then coalesce(closed_at, now()) else null end
  where id = p_id;
  if not found then raise exception 'inquiry not found'; end if;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'update', 'inquiries', p_id::text, jsonb_build_object('status', p_status));
end $$;

-- Turn an inquiry into a family account. The server then sends the account
-- holder invitation with create_invitation().
create or replace function convert_inquiry(p_id uuid, p_family_name text, p_plan text) returns uuid
language plpgsql security definer set search_path = public as $$
declare fam uuid; i inquiries%rowtype;
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  select * into i from inquiries where id = p_id for update;
  if not found then raise exception 'inquiry not found'; end if;
  if i.family_id is not null then raise exception 'this inquiry already has a family'; end if;
  fam := admin_create_family(p_family_name, p_plan);
  update inquiries set family_id = fam, status = 'invited', updated_at = now() where id = p_id;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'convert', 'inquiries', p_id::text, fam, '{}'::jsonb);
  return fam;
end $$;

-- ---------- 4. Operations ----------
create table operating_costs (
  id uuid primary key default gen_random_uuid(),
  service text not null unique,
  purpose text not null,
  plan text not null,
  monthly_cents int not null default 0 check (monthly_cents >= 0),
  launch_estimate_cents int not null default 0 check (launch_estimate_cents >= 0),
  status text not null check (status in ('not_created', 'free_tier', 'active', 'cancelled')),
  owner_note text not null default '',
  updated_by uuid references profiles (id),
  updated_at timestamptz not null default now()
);
create policy costs_read on operating_costs for select using (is_staff_admin());
create policy costs_update on operating_costs for update
  using (is_staff_admin()) with check (is_staff_admin() and updated_by = auth.uid());

-- Real configuration, not test data: what each service costs today and the
-- launch estimate from docs/ARCHITECTURE.md D18. Edit in the admin portal.
insert into operating_costs (service, purpose, plan, monthly_cents, launch_estimate_cents, status, owner_note) values
  ('Supabase', 'Database, sign-in and private file storage', 'Free (development project)', 0, 2500, 'not_created',
   'Pro (about $25/month) at launch for daily backups and no pausing.'),
  ('Vercel', 'Hosting the website and portals', 'Not used yet', 0, 2000, 'not_created',
   'The free Hobby plan does not allow commercial use. Pro is about $20 per seat per month.'),
  ('Resend', 'Sign-in codes, invitations and notifications by email', 'Not used yet', 0, 0, 'not_created',
   'Free tier covers about 3,000 emails a month. About $20/month beyond that.'),
  ('Stripe', 'Membership payments', 'Test mode only', 0, 0, 'not_created',
   'No monthly fee. About 2.9% + 30 cents per card payment once live payments are approved.'),
  ('Domain', 'villageexplorers web address', 'Not purchased', 0, 150, 'not_created',
   'About $12 to $20 a year.');

create trigger audit_operating_costs after update on operating_costs for each row execute function audit_row();

-- Counts for the founders' dashboard. Numbers only: no names, no children's records.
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
    'forms_open', (select count(*) from form_requests where status in ('open', 'returned')),
    'forms_to_review', (select count(*) from form_requests where status = 'submitted'),
    'inquiries_new', (select count(*) from inquiries where status = 'new'),
    'inquiries_open', (select count(*) from inquiries where status in ('new', 'contacted')),
    'invitations_pending', (select count(*) from invitations where accepted_at is null and revoked_at is null and expires_at > now()),
    'deletions_pending', (select count(*) from deletion_requests where completed_at is null and canceled_at is null),
    'plans_published_this_week', (select count(*) from weekly_plans where status = 'published'
        and week_start >= date_trunc('week', current_date)::date)
  ) into out;
  return out;
end $$;

-- Safety checks the dashboard shows in plain language.
create or replace function ops_health() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb; applied jsonb;
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  -- The migration log exists only where scripts/hosted/migrate.mjs has run.
  if to_regclass('ve_ops.schema_migrations') is not null then
    execute 'select coalesce(jsonb_agg(version order by version), ''[]''::jsonb) from ve_ops.schema_migrations' into applied;
  end if;
  select jsonb_build_object(
    'database_time', now(),
    'tables_without_rls', (select coalesce(jsonb_agg(c.relname order by c.relname), '[]'::jsonb)
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
    'anon_table_grants', (select count(*) from information_schema.role_table_grants
        where grantee = 'anon' and table_schema = 'public'),
    'anon_function_grants', (select count(*) from information_schema.role_routine_grants
        where grantee = 'anon' and routine_schema = 'public'),
    'migrations', applied,
    'last_audit_at', (select max(at) from audit_log),
    'unsent_dev_emails', (select count(*) from ve_auth.email_outbox where created_at > now() - interval '1 day')
  ) into out;
  return out;
end $$;

-- ---------- Row-level security for the new tables ----------
do $$
declare t text;
begin
  foreach t in array array['message_reads', 'form_templates', 'form_requests', 'form_responses', 'inquiries',
                           'operating_costs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['form_templates', 'form_requests', 'message_threads'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on %1$I for each row execute function audit_row()', t);
  end loop;
end $$;

-- ---------- 5. Grants ----------
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- Re-grant what "authenticated" needs (functions defined in 0003 and here).
grant execute on function
  create_family_account(text),
  create_invitation(uuid, text, text, uuid[], text, text, uuid, jsonb, interval),
  accept_invitation(text), caregiver_guidance(uuid), duplicate_master(uuid), publish_plan(uuid),
  unpublish_plan(uuid), personalize_adaptation(uuid, uuid, text, jsonb, uuid, uuid), review_feedback(text, uuid, text),
  admin_create_family(text, text), assign_staff(uuid, uuid, text), end_staff_assignment(uuid, uuid),
  revoke_caregiver(uuid, uuid), export_family_data(uuid), request_family_deletion(uuid),
  cancel_family_deletion(uuid), purge_family(uuid),
  child_perm(uuid, text), can_view_child_photos(uuid), family_entitlement(uuid, text), can_manage_child(uuid),
  is_staff(), is_staff_admin(), is_guardian(uuid), is_account_holder(uuid), child_family(uuid),
  consent_granted(uuid, uuid, consent_type), has_family_access(uuid), profile_visible(uuid),
  session_aal(), is_child_guardian(uuid), staff_family(uuid),
  can_see_thread(message_threads, uuid), form_request_visible(form_requests), valid_form_fields(jsonb),
  send_form(uuid, uuid, uuid, date), submit_form(uuid, jsonb, text), review_form(uuid, text, text),
  log_document_access(uuid), update_inquiry(uuid, text, text), convert_inquiry(uuid, text, text),
  ops_summary(), ops_health()
  to authenticated;
-- Server-only: message_recipients, submit_inquiry.
