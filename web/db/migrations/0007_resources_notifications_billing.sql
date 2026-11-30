-- Directive 005: security review fixes, family resources, notifications,
-- the founders' operations center and membership preparation.
--
-- 1. Security fixes found in review
--    a. A file saved with a DRAFT form answer was readable by the team and
--       the family's guardians before the form was sent. Draft files are now
--       readable only by the person who uploaded them, while they may still
--       answer the form; they join the form once it is submitted.
--    b. When a caregiver or guardian loses access to a child (or leaves the
--       family account), forms assigned to them go back to the guardians and
--       their unsent drafts are discarded, so nobody is left holding a form
--       they can't open and no one inherits their unsent answers.
--    c. Public inquiries: control characters are stripped, link-heavy
--       inquiries are flagged for review, and the database refuses more than
--       40 inquiries an hour in total (an IP address can be forged; this cap
--       can't be).
--    d. Account recovery for a family member who lost their email: two
--       different admins (one opens the case, another approves it), both
--       assigned to the family. Approval ends the old account's sessions and
--       child links; access comes back only through a fresh invitation.
--    e. Using an MFA recovery code alerts the other owners and admins.
-- 2. Family resources: Around the Table, On the Go, Coloring Sheets, Picky
--    Eater Corner, Special Education activity support and Caregiver Video
--    Training live in the existing library (master_resources) as
--    "collections". Sample content is flagged and labelled as sample until an
--    owner or admin approves it. Favorites (Try Again), highlights, a featured
--    Around the Table card and a weekend note on weekly plans.
-- 3. Membership: family resources need the "family_resources" entitlement
--    from a membership in good standing. Records a family already has
--    (plans published to their child, forms, messages, documents) never
--    depend on membership.
-- 4. Notifications (in-app; email is held, never sent, until switched on).
-- 5. Operations: technical administrators, support requests, planning time
--    and one function with the founders' business counts.
-- 6. Billing preparation for Stripe test mode: subscription states,
--    cancellation at period end, payment recovery grace and billing history.

-- ============ 1a. Draft form files stay private ============
alter table documents add column form_submitted boolean not null default true;

create or replace function attach_form_file(p_request uuid, p_id uuid, p_path text, p_filename text, p_type text) returns void
language plpgsql security definer set search_path = public as $$
declare r form_requests%rowtype;
begin
  select * into r from form_requests where id = p_request;
  if not found or not can_answer_form(r) then raise exception 'form not found'; end if;
  if r.status not in ('open', 'draft', 'returned') then raise exception 'this form is not waiting for answers'; end if;
  if (select count(*) from documents where form_request_id = r.id) >= 20 then raise exception 'too many files on this form'; end if;
  if p_type not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp') then raise exception 'file type not allowed'; end if;
  insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by,
                         share_with_caregivers, form_request_id, form_submitted)
  values (p_id, r.family_id, r.child_id, 'family_document', p_path, left(p_filename, 120), p_type, auth.uid(), false, r.id, false);
end $$;

-- The files a submitted answer points at join the form.
create or replace function mark_form_files_submitted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update documents set form_submitted = true
  where form_request_id = new.request_id and not form_submitted
    and id::text in (select value from jsonb_each_text(new.answers));
  return null;
end $$;
create trigger form_files_submitted after insert on form_responses
  for each row execute function mark_form_files_submitted();

-- ============ 2 (tables used by the document policy) ============
create table highlights (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references children (id) on delete cascade,
  family_id uuid not null references families (id) on delete cascade,
  author_id uuid not null references profiles (id) on delete cascade,
  kind text not null check (kind in ('photo', 'win', 'quote')),
  body text not null default '' check (length(body) <= 1000),
  -- Mockup: "Bianca only" (team) or "Bianca and approved caregivers" (circle).
  audience text not null check (audience in ('team', 'circle')),
  plan_item_id uuid references plan_items (id) on delete set null,
  week_start date,
  checkin_id uuid references weekly_checkins (id) on delete set null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  check (kind = 'photo' or removed_at is not null or length(trim(body)) >= 2)
);
create index on highlights (child_id, created_at desc) where removed_at is null;

alter table documents add column highlight_id uuid references highlights (id) on delete cascade;

create or replace function highlight_visible(h highlights) returns boolean
language sql stable security definer set search_path = public as $$
  select h.removed_at is null and child_perm(h.child_id, 'access')
     and (h.kind <> 'photo' or can_view_child_photos(h.child_id))
     and (staff_family(h.family_id) or h.author_id = auth.uid() or h.audience = 'circle')
$$;

drop policy docs_read on documents;
create policy docs_read on documents for select using (
  case
    when form_request_id is not null then exists (
      select 1 from form_requests r where r.id = form_request_id and (
        case when form_submitted then staff_family(r.family_id) or form_request_visible(r)
             else uploaded_by = auth.uid() and can_answer_form(r) end))
    when highlight_id is not null then exists (
      select 1 from highlights h where h.id = highlight_id and highlight_visible(h))
    when kind = 'photo' then can_view_child_photos(child_id)
      and (uploaded_by = auth.uid() or staff_family(family_id) or is_child_guardian(child_id) or share_with_caregivers)
    when staff_family(family_id) then true
    when shared_with_user = auth.uid() and child_id is not null and exists (
      select 1 from child_caregivers where child_id = documents.child_id and user_id = auth.uid() and status = 'active') then true
    when child_id is null then is_guardian(family_id)
    else is_child_guardian(child_id) or child_perm(child_id, 'view_documents')
  end);

drop policy docs_insert on documents;
create policy docs_insert on documents for insert with check (
  uploaded_by = auth.uid() and form_request_id is null and (
    (kind = 'photo' and child_perm(child_id, 'upload_photos') and consent_granted(family_id, child_id, 'photo_storage'))
    or (kind <> 'photo' and highlight_id is null and (staff_family(family_id)
        or (child_id is null and is_guardian(family_id))
        or (child_id is not null and is_child_guardian(child_id))))
  ) and (shared_with_user is null or staff_family(family_id))
    and (highlight_id is null or exists (
      select 1 from highlights h where h.id = highlight_id and h.author_id = auth.uid()
      and h.child_id = documents.child_id and h.kind = 'photo' and h.removed_at is null)));

-- ============ 1b. Losing access releases assigned forms ============
create or replace function release_form_assignments(p_user uuid, p_child uuid, p_family uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_child is not null and (
       exists (select 1 from child_guardians where child_id = p_child and user_id = p_user and status = 'active')
    or exists (select 1 from child_caregivers where child_id = p_child and user_id = p_user and status = 'active')) then
    return; -- still connected to the child another way
  end if;
  with released as (
    update form_requests set assignee_id = null, status = case when status = 'draft' then 'open' else status end
    where assignee_id = p_user and status in ('open', 'draft', 'returned')
      and ((p_child is not null and child_id = p_child)
        or (p_family is not null and child_id is null and family_id = p_family))
    returning id
  )
  delete from form_drafts d using released r where d.request_id = r.id;
end $$;

create or replace function on_child_link_ended() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' or (old.status = 'active' and new.status <> 'active') then
    perform release_form_assignments(old.user_id, old.child_id, null);
  end if;
  return null;
end $$;
create trigger caregiver_link_ended after update or delete on child_caregivers
  for each row execute function on_child_link_ended();
create trigger guardian_link_ended after update or delete on child_guardians
  for each row execute function on_child_link_ended();

create or replace function on_family_member_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform release_form_assignments(old.user_id, null, old.family_id);
  return null;
end $$;
create trigger family_member_removed after delete on family_members
  for each row execute function on_family_member_removed();

-- ============ 1c. Public inquiries ============
alter table inquiries add column flagged text check (length(flagged) <= 200);

create or replace function submit_inquiry(
  p_name text, p_email text, p_children text, p_interests text, p_message text, p_how_heard text, p_consent boolean
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  id uuid;
  ctl constant text := '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]';
  n text := trim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'));
  msg text := trim(regexp_replace(coalesce(p_message, ''), ctl, '', 'g'));
  flag text;
begin
  if not coalesce(p_consent, false) then raise exception 'consent to be contacted is required'; end if;
  -- A ceiling no forged address can get around.
  if (select count(*) from inquiries where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'too many inquiries right now';
  end if;
  if n ~* '(https?://|www\.)' then flag := 'The name contains a web address.';
  elsif (select count(*) from regexp_matches(msg, 'https?://|www\.', 'gi')) >= 2 then flag := 'The message contains several links.';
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

-- ============ 4. Notifications (tables first: later sections call notify) ============
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  kind text not null check (kind in ('plan', 'upcoming', 'message', 'form', 'revision', 'checkin', 'invitation', 'billing', 'admin')),
  title text not null check (length(title) between 2 and 200),
  body text not null default '' check (length(body) <= 500),
  href text check (href ~ '^/[A-Za-z0-9/_?=&.%#-]*$'),
  family_id uuid references families (id) on delete cascade,
  child_id uuid references children (id) on delete cascade,
  dedupe_key text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (user_id, dedupe_key)
);
create index on notifications (user_id, created_at desc);

create table notification_preferences (
  user_id uuid not null references profiles (id) on delete cascade,
  kind text not null check (kind in ('plan', 'upcoming', 'message', 'form', 'revision', 'checkin', 'invitation', 'billing', 'admin')),
  in_app boolean not null default true,
  email boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);

-- Emails a person asked for. Held, never sent, until transactional email is
-- approved and configured (see lib/notifyEmail.ts). Server only.
create table notification_emails (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references notifications (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  status text not null default 'held' check (status in ('held', 'sent', 'cancelled')),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

-- Only the database writes notifications. A repeat with the same key either
-- refreshes the notification (new message in a thread) or is skipped.
create or replace function notify(p_user uuid, p_kind text, p_title text, p_body text, p_href text,
                                  p_family uuid, p_child uuid, p_key text, p_refresh boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare pref notification_preferences%rowtype; nid uuid;
begin
  if p_user is null then return; end if;
  select * into pref from notification_preferences where user_id = p_user and kind = p_kind;
  if found and not pref.in_app and not pref.email then return; end if;
  if p_key is null then
    insert into notifications (user_id, kind, title, body, href, family_id, child_id)
    values (p_user, p_kind, left(p_title, 200), left(coalesce(p_body, ''), 500), p_href, p_family, p_child)
    returning id into nid;
  elsif p_refresh then
    insert into notifications (user_id, kind, title, body, href, family_id, child_id, dedupe_key)
    values (p_user, p_kind, left(p_title, 200), left(coalesce(p_body, ''), 500), p_href, p_family, p_child, p_key)
    on conflict (user_id, dedupe_key) do update
      set title = excluded.title, body = excluded.body, href = excluded.href, created_at = now(), read_at = null
    returning id into nid;
  else
    insert into notifications (user_id, kind, title, body, href, family_id, child_id, dedupe_key)
    values (p_user, p_kind, left(p_title, 200), left(coalesce(p_body, ''), 500), p_href, p_family, p_child, p_key)
    on conflict (user_id, dedupe_key) do nothing
    returning id into nid;
  end if;
  if nid is null then return; end if;
  -- In-app switched off but email on: keep the row only as the email's source, already read.
  if found and not pref.in_app then update notifications set read_at = now() where id = nid; end if;
  if found and pref.email then
    insert into notification_emails (notification_id, user_id) values (nid, p_user);
  end if;
end $$;

create or replace function notify_admins(p_title text, p_body text, p_href text, p_key text, p_except uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  for u in select user_id from staff_members where active and role in ('owner', 'admin') and user_id is distinct from p_except loop
    perform notify(u, 'admin', p_title, p_body, p_href, null, null, p_key);
  end loop;
end $$;

create or replace function notify_family_staff(p_family uuid, p_title text, p_body text, p_href text, p_key text, p_except uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  for u in select a.staff_id from staff_assignments a join staff_members s on s.user_id = a.staff_id and s.active
           where a.family_id = p_family and a.ended_at is null and a.staff_id is distinct from p_except loop
    perform notify(u, 'admin', p_title, p_body, p_href, p_family, null, p_key);
  end loop;
end $$;

-- What a person's notifications show is limited to what they can still see.
alter table notifications enable row level security;
alter table notifications force row level security;
alter table notification_preferences enable row level security;
alter table notification_preferences force row level security;
alter table notification_emails enable row level security;
alter table notification_emails force row level security;

create policy notifications_read on notifications for select using (
  user_id = auth.uid()
  and (family_id is null or has_family_access(family_id) or (is_staff_admin() and kind in ('message', 'admin')))
  and (child_id is null or child_perm(child_id, 'access') or (is_staff_admin() and kind = 'message')));
create policy prefs_own on notification_preferences for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function mark_notifications_read(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics n = row_count;
  return n;
end $$;

-- Adults who see a child's plan.
create or replace function plan_viewers(p_child uuid) returns table (user_id uuid)
language sql stable security definer set search_path = public as $$
  select user_id from child_guardians where child_id = p_child and status = 'active'
  union select user_id from child_caregivers where child_id = p_child and status = 'active' and can_view_plan
$$;

-- Who answers a form (for "you have a form" and "revision requested").
create or replace function form_answerers(r form_requests) returns table (user_id uuid)
language sql stable security definer set search_path = public as $$
  select r.assignee_id where r.assignee_id is not null
  union select fm.user_id from family_members fm where r.assignee_id is null and r.child_id is null and fm.family_id = r.family_id
  union select g.user_id from child_guardians g where r.assignee_id is null and r.child_id is not null
                                                  and g.child_id = r.child_id and g.status = 'active'
$$;

create or replace function on_plan_published() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid; c children%rowtype;
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    select * into c from children where id = new.child_id;
    for u in select user_id from plan_viewers(new.child_id) loop
      perform notify(u, 'plan', c.first_name || '''s plan for the week of ' || to_char(new.week_start, 'FMMonth FMDD') || ' is ready',
                     'Open it to see the week''s activities.', '/portal/children/' || c.id, c.family_id, c.id, 'plan:' || new.id);
    end loop;
  end if;
  return null;
end $$;
create trigger notify_plan_published after update on weekly_plans for each row execute function on_plan_published();

create or replace function on_message_posted() returns trigger
language plpgsql security definer set search_path = public as $$
declare t message_threads%rowtype; u uuid; who text; staff boolean;
begin
  select * into t from message_threads where id = new.thread_id;
  select coalesce(display_name, 'Someone') into who from profiles where id = new.author_id;
  for u in select p.user_id from thread_candidates(t) p where p.user_id <> new.author_id and can_see_thread(t, p.user_id) loop
    staff := exists (select 1 from staff_members where user_id = u and active);
    perform notify(u, 'message', 'New message: ' || left(t.subject, 150), 'From ' || who,
                   case when staff then '/admin/messages/' else '/portal/messages/' end || t.id,
                   t.family_id, t.child_id, 'thread:' || t.id);
  end loop;
  return null;
end $$;
create trigger notify_message_posted after insert on messages for each row execute function on_message_posted();

create or replace function on_form_request_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if tg_op = 'INSERT' then
    for u in select user_id from form_answerers(new) loop
      perform notify(u, 'form', 'New form to fill in: ' || new.title,
                     case when new.due_on is not null then 'Please return it by ' || to_char(new.due_on, 'FMMonth FMDD') || '.' else '' end,
                     '/portal/forms/' || new.id, new.family_id, new.child_id, 'form:' || new.id);
    end loop;
  elsif new.status = 'returned' and old.status is distinct from 'returned' then
    for u in select user_id from form_answerers(new) loop
      perform notify(u, 'revision', 'Revision requested: ' || new.title, left(coalesce(new.review_note, ''), 300),
                     '/portal/forms/' || new.id, new.family_id, new.child_id, 'form:' || new.id);
    end loop;
  elsif new.status = 'submitted' and old.status is distinct from 'submitted' then
    perform notify_family_staff(new.family_id, 'Form sent: ' || new.title, 'Waiting for review.',
                                '/admin/forms/requests/' || new.id, 'formreview:' || new.id, auth.uid());
  elsif new.assignee_id is distinct from old.assignee_id and new.status in ('open', 'draft', 'returned') then
    for u in select user_id from form_answerers(new) loop
      perform notify(u, 'form', 'Form to fill in: ' || new.title, '', '/portal/forms/' || new.id,
                     new.family_id, new.child_id, 'form:' || new.id);
    end loop;
  end if;
  return null;
end $$;
create trigger notify_form_request after insert or update on form_requests for each row execute function on_form_request_change();

create or replace function on_checkin_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare c children%rowtype;
begin
  select * into c from children where id = new.child_id;
  perform notify_family_staff(c.family_id, 'New weekly check-in for ' || c.first_name, 'Waiting for review.',
                              '/admin/feedback', 'checkin:' || new.id, new.author_id);
  return null;
end $$;
create trigger notify_checkin after insert on weekly_checkins for each row execute function on_checkin_added();

create or replace function on_inquiry_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notify_admins('New family inquiry' || case when new.flagged is not null then ' (flagged)' else '' end,
                        'Waiting for a reply.', '/admin/inquiries/' || new.id, 'inquiry:' || new.id);
  return null;
end $$;
create trigger notify_inquiry after insert on inquiries for each row execute function on_inquiry_added();

-- Someone who already has an account is invited to another family or child.
create or replace function on_invitation_added() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  select au.id into u from auth.users au join profiles p on p.id = au.id where lower(au.email) = new.email;
  if u is not null then
    perform notify(u, 'invitation', 'You''ve been invited to join a family on Village Explorers',
                   'Open the link in the email we sent you to accept it.', '/portal', null, null, 'invite:' || new.id, false);
  end if;
  return null;
end $$;
create trigger notify_invitation after insert on invitations for each row execute function on_invitation_added();

create or replace function on_deletion_requested() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notify_admins('A family asked for their account to be deleted', 'The grace period has started.',
                        '/admin/families/' || new.family_id, 'deletion:' || new.id);
  return null;
end $$;
create trigger notify_deletion after insert on deletion_requests for each row execute function on_deletion_requested();

-- 1e. MFA recovery codes.
create or replace function on_audit_recover() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if new.action = 'recover' then
    select coalesce(display_name, 'A team member') into who from profiles where id = new.actor_id;
    perform notify_admins(who || ' used a recovery code', 'Their authenticator was removed and they were signed out on other devices. If this wasn''t them, end their staff access.',
                          '/admin/operations', 'recover:' || new.id, new.actor_id);
  end if;
  return null;
end $$;
create trigger notify_recover after insert on audit_log for each row execute function on_audit_recover();

-- Time-based reminders for the person signed in: tomorrow's activities, and
-- from Friday a weekly check-in nudge. Safe to call on every page load.
create or replace function refresh_my_reminders(p_today date default current_date) returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r record; n int := 0;
begin
  if me is null then return 0; end if;
  for r in
    select i.id item, m.title, c.id child, c.first_name, c.family_id
    from plan_items i join weekly_plans p on p.id = i.plan_id join master_resources m on m.id = i.master_id
    join children c on c.id = p.child_id
    where p.status = 'published' and i.scheduled_on = p_today + 1
      and c.id in (select child_id from child_guardians where user_id = me and status = 'active'
                   union select child_id from child_caregivers where user_id = me and status = 'active' and can_view_plan)
  loop
    perform notify(me, 'upcoming', 'Tomorrow with ' || r.first_name || ': ' || r.title, 'Have a look at what you''ll need.',
                   '/portal/children/' || r.child || '/activity/' || r.item, r.family_id, r.child, 'upcoming:' || r.item, false);
    n := n + 1;
  end loop;
  if extract(isodow from p_today) >= 5 then
    for r in
      select c.id child, c.first_name, c.family_id, p.week_start
      from weekly_plans p join children c on c.id = p.child_id
      where p.status = 'published' and p.week_start = date_trunc('week', p_today)::date
        and c.id in (select child_id from child_guardians where user_id = me and status = 'active'
                     union select child_id from child_caregivers where user_id = me and status = 'active' and can_log_observations)
        and not exists (select 1 from weekly_checkins w where w.child_id = c.id and w.author_id = me and w.week_start = p.week_start)
    loop
      perform notify(me, 'checkin', 'How did ' || r.first_name || '''s week go?',
                     'A short check-in helps Bianca and Alex plan the next one.',
                     '/portal/children/' || r.child || '/check-in', r.family_id, r.child, 'checkin:' || r.child || ':' || r.week_start, false);
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;

-- ============ 1d. Account recovery with two admins ============
create table account_recoveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  family_id uuid not null references families (id) on delete cascade,
  new_email text not null check (new_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(new_email) <= 254),
  -- How the team confirmed who they are (a call back on a known number, a
  -- video call). Never an ID number.
  verification text not null check (length(verification) between 20 and 2000),
  opened_by uuid not null references profiles (id),
  opened_at timestamptz not null default now(),
  approved_by uuid references profiles (id),
  approved_at timestamptz,
  canceled_at timestamptz,
  check (approved_by is null or approved_by <> opened_by)
);
alter table account_recoveries enable row level security;
alter table account_recoveries force row level security;
create policy recoveries_read on account_recoveries for select using (is_staff_admin() and staff_family(family_id));

create or replace function open_account_recovery(p_user uuid, p_family uuid, p_new_email text, p_verification text) returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if not (is_staff_admin() and staff_family(p_family)) then raise exception 'only an assigned admin can open a recovery'; end if;
  if not exists (select 1 from family_members where family_id = p_family and user_id = p_user) then
    raise exception 'that person is not on this family account';
  end if;
  if exists (select 1 from account_recoveries where user_id = p_user and family_id = p_family
             and approved_at is null and canceled_at is null and opened_at > now() - interval '7 days') then
    raise exception 'a recovery is already open for this person';
  end if;
  insert into account_recoveries (user_id, family_id, new_email, verification, opened_by)
  values (p_user, p_family, lower(trim(p_new_email)), trim(p_verification), auth.uid()) returning id into rid;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'open', 'account_recovery', rid::text, p_family, '{}'::jsonb);
  perform notify_admins('Account recovery waiting for a second admin', 'Another owner or admin needs to approve it.',
                        '/admin/families/' || p_family, 'recovery:' || rid, auth.uid());
  return rid;
end $$;

-- Approval ends the old account's access to this family. The caller then
-- sends a fresh invitation to the new address (see the returned details).
create or replace function approve_account_recovery(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r account_recoveries%rowtype; m family_members%rowtype; kids uuid[]; rel text;
begin
  select * into r from account_recoveries where id = p_id for update;
  if not found then raise exception 'recovery not found'; end if;
  if not (is_staff_admin() and staff_family(r.family_id)) then raise exception 'only an assigned admin can approve'; end if;
  if r.opened_by = auth.uid() then raise exception 'a different admin must approve this recovery'; end if;
  if r.approved_at is not null or r.canceled_at is not null then raise exception 'this recovery is closed'; end if;
  if r.opened_at < now() - interval '7 days' then raise exception 'this recovery has expired; open a new one'; end if;
  select * into m from family_members where family_id = r.family_id and user_id = r.user_id;
  if not found then raise exception 'that person is no longer on this family account'; end if;
  select array_agg(g.child_id), min(g.relationship) into kids, rel
  from child_guardians g join children c on c.id = g.child_id
  where g.user_id = r.user_id and c.family_id = r.family_id and g.status = 'active';

  update ve_auth.sessions set revoked_at = now() where user_id = r.user_id and revoked_at is null;
  update child_guardians g set status = 'revoked', revoked_at = now()
  from children c where c.id = g.child_id and c.family_id = r.family_id and g.user_id = r.user_id and g.status = 'active';
  update child_caregivers cc set status = 'revoked', revoked_at = now()
  from children c where c.id = cc.child_id and c.family_id = r.family_id and cc.user_id = r.user_id and cc.status = 'active';
  delete from family_members where family_id = r.family_id and user_id = r.user_id;
  update account_recoveries set approved_by = auth.uid(), approved_at = now() where id = p_id;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'approve', 'account_recovery', p_id::text, r.family_id, jsonb_build_object('role', m.role));
  return jsonb_build_object('family_id', r.family_id, 'email', r.new_email, 'kind', m.role::text,
                            'child_ids', coalesce(to_jsonb(kids), '[]'::jsonb), 'relationship', coalesce(rel, 'parent'));
end $$;

create or replace function cancel_account_recovery(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r account_recoveries%rowtype;
begin
  select * into r from account_recoveries where id = p_id for update;
  if not found or not (is_staff_admin() and staff_family(r.family_id)) then raise exception 'recovery not found'; end if;
  if r.approved_at is not null or r.canceled_at is not null then raise exception 'this recovery is closed'; end if;
  update account_recoveries set canceled_at = now() where id = p_id;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'cancel', 'account_recovery', p_id::text, r.family_id, '{}'::jsonb);
end $$;

-- ============ 3. Membership states and entitlements ============
alter table family_memberships
  add column cancel_at_period_end boolean not null default false,
  add column canceled_at timestamptz,
  add column grace_until timestamptz,
  add column provider_status text,
  add column provider_subscription_ref text,
  add column test_mode boolean not null default true,
  add column started_at timestamptz not null default now();

-- Trialing or active; or past due while the payment-recovery grace lasts.
create or replace function membership_in_good_standing(fam uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from family_memberships m where m.family_id = fam and (
    m.status in ('trialing', 'active') or (m.status = 'past_due' and m.grace_until > now())))
$$;

create or replace function family_entitlement(fam uuid, key text) returns jsonb
language sql stable security definer set search_path = public as $$
  select p.entitlements -> key
  from family_memberships m join membership_plans p on p.code = m.plan_code
  where m.family_id = fam and membership_in_good_standing(fam)
$$;

-- May the signed-in person use the family resource collections? Any family
-- they belong to (or care for a child in) with the entitlement will do.
create or replace function family_resources_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff() or exists (
    select 1 from (
      select family_id from family_members where user_id = auth.uid()
      union select c.family_id from child_caregivers cc join children c on c.id = cc.child_id
            where cc.user_id = auth.uid() and cc.status = 'active') f
    where coalesce((family_entitlement(f.family_id, 'family_resources'))::boolean, false))
$$;

create table billing_events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families (id) on delete cascade,
  provider_event_id text unique,
  kind text not null check (kind in ('subscription_started', 'payment_succeeded', 'payment_failed', 'payment_recovered',
                                     'plan_changed', 'cancellation_requested', 'cancellation_withdrawn', 'canceled', 'refund')),
  plan_code text references membership_plans (code),
  amount_cents int check (amount_cents >= 0),
  currency text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  description text not null default '' check (length(description) <= 300),
  test_mode boolean not null,
  recorded_by uuid references profiles (id) on delete set null,
  occurred_at timestamptz not null default now()
);
create index on billing_events (family_id, occurred_at desc);
alter table billing_events enable row level security;
alter table billing_events force row level security;
create policy billing_read on billing_events for select
  using (is_account_holder(family_id) or staff_family(family_id) or is_staff_admin());

create or replace function is_production() returns boolean
language plpgsql stable security definer set search_path = public as $$
declare env text;
begin
  if to_regclass('ve_ops.environment') is null then return false; end if;
  execute 'select name from ve_ops.environment limit 1' into env;
  return env = 'production';
end $$;

-- The one place a billing provider's event changes a membership. Server only
-- (the webhook verifies the provider's signature first). Live events are
-- refused: live payments are not enabled.
create or replace function apply_billing_event(
  p_family uuid, p_event_id text, p_kind text, p_plan text, p_period_end timestamptz,
  p_amount_cents int, p_test_mode boolean, p_description text default ''
) returns boolean
language plpgsql security definer set search_path = public as $$
declare holder uuid;
begin
  if not coalesce(p_test_mode, false) then raise exception 'live payments are not enabled'; end if;
  if not exists (select 1 from families where id = p_family) then raise exception 'family not found'; end if;
  if p_event_id is not null and exists (select 1 from billing_events where provider_event_id = p_event_id) then
    return false; -- already applied (providers resend events)
  end if;
  insert into billing_events (family_id, provider_event_id, kind, plan_code, amount_cents, description, test_mode, recorded_by)
  values (p_family, p_event_id, p_kind, p_plan, p_amount_cents, left(coalesce(p_description, ''), 300), true, auth.uid());

  if p_kind = 'subscription_started' then
    insert into family_memberships (family_id, plan_code, status, current_period_end, provider_status, test_mode)
    values (p_family, coalesce(p_plan, 'tier_9'), 'active', p_period_end, 'active', true)
    on conflict (family_id) do update set plan_code = coalesce(p_plan, family_memberships.plan_code), status = 'active',
      current_period_end = coalesce(p_period_end, family_memberships.current_period_end), grace_until = null,
      cancel_at_period_end = false, canceled_at = null, provider_status = 'active', updated_at = now();
  elsif p_kind in ('payment_succeeded', 'payment_recovered') then
    update family_memberships set status = 'active', grace_until = null, provider_status = 'active',
      current_period_end = coalesce(p_period_end, current_period_end), updated_at = now() where family_id = p_family;
  elsif p_kind = 'payment_failed' then
    update family_memberships set status = 'past_due', provider_status = 'past_due',
      grace_until = coalesce(grace_until, now() + interval '7 days'), updated_at = now()
    where family_id = p_family and status <> 'canceled';
    select user_id into holder from family_members where family_id = p_family and role = 'account_holder';
    perform notify(holder, 'billing', 'A membership payment didn''t go through',
                   'Your child''s records stay available. Update the payment within 7 days to keep weekly resources.',
                   '/portal/account#membership', p_family, null, 'billing:failed:' || coalesce(p_event_id, gen_random_uuid()::text));
  elsif p_kind = 'plan_changed' then
    update family_memberships set plan_code = p_plan, updated_at = now() where family_id = p_family;
  elsif p_kind = 'canceled' then
    update family_memberships set status = 'canceled', provider_status = 'canceled', canceled_at = now(),
      cancel_at_period_end = false, grace_until = null, updated_at = now() where family_id = p_family;
  end if;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'billing', 'family_memberships', p_family::text, p_family, jsonb_build_object('kind', p_kind, 'test_mode', true));
  return true;
end $$;

-- Staff in a test environment record an event by hand (no provider yet).
create or replace function record_test_billing_event(p_family uuid, p_kind text, p_plan text default null) returns void
language plpgsql security definer set search_path = public as $$
declare amt int;
begin
  if not (is_staff_admin() and staff_family(p_family)) then raise exception 'only an assigned admin can do this'; end if;
  if is_production() then raise exception 'test billing events are not allowed in production'; end if;
  if p_kind not in ('subscription_started', 'payment_succeeded', 'payment_failed', 'payment_recovered', 'plan_changed', 'canceled') then
    raise exception 'unknown billing event';
  end if;
  select p.price_cents into amt from membership_plans p
  where p.code = coalesce(p_plan, (select plan_code from family_memberships where family_id = p_family));
  perform apply_billing_event(p_family, 'manual_' || gen_random_uuid(), p_kind, p_plan,
                              case when p_kind in ('subscription_started', 'payment_succeeded', 'payment_recovered')
                                   then now() + interval '1 month' end,
                              case when p_kind in ('payment_succeeded', 'payment_recovered', 'payment_failed', 'subscription_started') then amt end,
                              true, 'Recorded by hand in test mode');
end $$;

-- Mockup: a Cancel Membership option in the family portal. Month to month:
-- it stops the next renewal; access lasts until the period ends.
create or replace function request_cancellation(p_family uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m family_memberships%rowtype;
begin
  if not is_account_holder(p_family) then raise exception 'only the account holder can cancel the membership'; end if;
  select * into m from family_memberships where family_id = p_family for update;
  if not found or m.status = 'canceled' then raise exception 'there is no membership to cancel'; end if;
  if m.cancel_at_period_end then return; end if;
  update family_memberships set cancel_at_period_end = true, updated_at = now() where family_id = p_family;
  insert into billing_events (family_id, kind, plan_code, description, test_mode, recorded_by)
  values (p_family, 'cancellation_requested', m.plan_code, 'Renewal stopped. Access continues until the period ends.', m.test_mode, auth.uid());
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'cancel', 'family_memberships', p_family::text, p_family, '{}'::jsonb);
  perform notify_admins('A family stopped their membership renewal', '', '/admin/families/' || p_family, 'cancel:' || p_family || ':' || now()::date);
end $$;

create or replace function withdraw_cancellation(p_family uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m family_memberships%rowtype;
begin
  if not is_account_holder(p_family) then raise exception 'only the account holder can change the membership'; end if;
  select * into m from family_memberships where family_id = p_family for update;
  if not found or not m.cancel_at_period_end then return; end if;
  update family_memberships set cancel_at_period_end = false, updated_at = now() where family_id = p_family;
  insert into billing_events (family_id, kind, plan_code, description, test_mode, recorded_by)
  values (p_family, 'cancellation_withdrawn', m.plan_code, 'Renewal turned back on.', m.test_mode, auth.uid());
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'resume', 'family_memberships', p_family::text, p_family, '{}'::jsonb);
end $$;

-- ============ 2. Family resources ============
alter table master_resources
  add column collection text check (collection in ('around_the_table', 'on_the_go', 'coloring', 'picky_eater', 'adapted', 'training')),
  -- Sample content written for testing the software, not by Bianca and Alex.
  add column sample boolean not null default false,
  add column summary text not null default '' check (length(summary) <= 500),
  add column tags text[] not null default '{}',
  add column position int not null default 0,
  add column related uuid[] not null default '{}',
  add column approved_by uuid references profiles (id) on delete set null,
  add column approved_at timestamptz,
  add column published_at timestamptz;
create index on master_resources (collection, status, position);
alter table master_resources add constraint master_collection_kind check (
  collection is null
  or (collection = 'around_the_table' and kind = 'activity' and coalesce(body ->> 'card', '') in ('topic', 'game'))
  or (collection = 'on_the_go' and kind = 'activity')
  or (collection = 'coloring' and kind = 'printable')
  or (collection = 'picky_eater' and kind in ('recipe', 'caregiver_guide'))
  or (collection = 'adapted' and kind = 'activity')
  or (collection = 'training' and kind = 'video'));
-- A video link must be an https address (the video itself is hosted elsewhere).
alter table master_resources add constraint master_video_url check (
  coalesce(body ->> 'video_url', '') = '' or body ->> 'video_url' ~ '^https://[^\s<>"]+$');

alter table weekly_plans
  add column featured_card uuid references master_resources (id) on delete set null,
  add column weekend_note text check (length(weekend_note) <= 1000);

-- Library resources used by a plan the person can see stay readable whatever
-- their membership: the plan is the family's record.
create or replace function master_in_my_plans(p_master uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from weekly_plans p
    where p.status = 'published' and child_perm(p.child_id, 'view_plan')
      and (p.featured_card = p_master or exists (select 1 from plan_items i where i.plan_id = p.id and i.master_id = p_master)))
$$;

drop policy masters_read on master_resources;
create policy masters_read on master_resources for select using (
  is_staff()
  or (status = 'published' and (family_resources_allowed() or master_in_my_plans(id))));

create or replace function publish_resource(p_id uuid, p_status publish_status) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'staff only'; end if;
  update master_resources set status = p_status, updated_at = now(),
    published_at = case when p_status = 'published' then coalesce(published_at, now()) else published_at end
  where id = p_id;
  if not found then raise exception 'resource not found'; end if;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), p_status::text, 'master_resources', p_id::text, '{}'::jsonb);
end $$;

-- Only an owner or admin can say a resource is theirs (no longer sample).
create or replace function approve_resource(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff_admin() then raise exception 'only an owner or admin can approve content'; end if;
  update master_resources set sample = false, approved_by = auth.uid(), approved_at = now(), updated_at = now() where id = p_id;
  if not found then raise exception 'resource not found'; end if;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'approve', 'master_resources', p_id::text, '{}'::jsonb);
end $$;

-- Coloring sheets and printables: files in private storage under library/.
create table library_files (
  id uuid primary key default gen_random_uuid(),
  master_id uuid not null references master_resources (id) on delete cascade,
  storage_path text not null unique check (storage_path ~ '^library/[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|png|jpg|webp)$'),
  filename text not null check (length(filename) <= 120),
  content_type text not null check (content_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  uploaded_by uuid not null references profiles (id),
  created_at timestamptz not null default now()
);
alter table library_files enable row level security;
alter table library_files force row level security;
-- Readable exactly when the resource is (the resource's own policy decides).
create policy library_files_read on library_files for select
  using (exists (select 1 from master_resources m where m.id = master_id));
create policy library_files_write on library_files for all using (is_staff()) with check (is_staff() and uploaded_by = auth.uid());

-- Try Again: favorites follow the adult, across households.
create table resource_favorites (
  user_id uuid not null default auth.uid() references profiles (id) on delete cascade,
  master_id uuid not null references master_resources (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, master_id)
);
alter table resource_favorites enable row level security;
alter table resource_favorites force row level security;
create policy favorites_own on resource_favorites for all
  using (user_id = auth.uid() and exists (select 1 from master_resources m where m.id = master_id))
  with check (user_id = auth.uid() and exists (select 1 from master_resources m where m.id = master_id));

-- Highlights (table above). Wins and quotes from adults who log notes; photos
-- from adults who may upload photos, with photo-storage consent.
alter table highlights enable row level security;
alter table highlights force row level security;
create policy highlights_read on highlights for select using (highlight_visible(highlights));
create policy highlights_insert on highlights for insert with check (
  author_id = auth.uid() and removed_at is null and checkin_id is null
  and family_id = child_family(child_id)
  and (is_child_guardian(child_id) or child_perm(child_id, 'log_observations'))
  and (kind <> 'photo' or (child_perm(child_id, 'upload_photos') and consent_granted(family_id, child_id, 'photo_storage')))
  and (plan_item_id is null or exists (
        select 1 from plan_items i join weekly_plans p on p.id = i.plan_id where i.id = plan_item_id and p.child_id = highlights.child_id)));

-- Remove a highlight: its author, or an assigned staff member. Returns the
-- photo's storage path so the server can delete the file.
create or replace function remove_highlight(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare h highlights%rowtype; path text;
begin
  select * into h from highlights where id = p_id and removed_at is null;
  if not found or not (h.author_id = auth.uid() or staff_family(h.family_id)) then raise exception 'highlight not found'; end if;
  update highlights set removed_at = now(), body = '' where id = p_id;
  delete from documents where highlight_id = p_id returning storage_path into path;
  insert into audit_log (actor_id, action, entity, entity_id, family_id, details)
  values (auth.uid(), 'remove', 'highlights', p_id::text, h.family_id, jsonb_build_object('kind', h.kind));
  return path;
end $$;

-- Bring saved highlights into one's own weekly check-in.
create or replace function attach_highlights(p_checkin uuid, p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare c weekly_checkins%rowtype; n int;
begin
  select * into c from weekly_checkins where id = p_checkin;
  if not found or c.author_id <> auth.uid() then raise exception 'check-in not found'; end if;
  update highlights set checkin_id = p_checkin
  where id = any (p_ids) and author_id = auth.uid() and child_id = c.child_id and removed_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- Requests for help adapting an activity, and for agreement help, are
-- message threads with a topic, so they inherit the thread rules.
alter table message_threads add column topic text check (topic in ('activity_help', 'agreement_help'));

-- ============ 5. Operations ============
-- Technical administration is separate from family records: a technical
-- administrator sees infrastructure health and support requests, and no
-- family unless an admin assigns them (which is recorded).
alter table staff_members add column technical boolean not null default false;

create or replace function is_technical() returns boolean
language sql stable security definer set search_path = public as $$
  select session_aal() = 'aal2' and exists (
    select 1 from staff_members where user_id = auth.uid() and active and (technical or role in ('owner', 'admin')))
$$;

create or replace function ops_health() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb; applied jsonb;
begin
  if not is_technical() then raise exception 'admins only (or technical staff)'; end if;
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
    'unsent_dev_emails', (select count(*) from ve_auth.email_outbox where created_at > now() - interval '1 day'),
    'held_notification_emails', (select count(*) from notification_emails where status = 'held'),
    'database_bytes', pg_database_size(current_database()),
    'stored_files', (select count(*) from documents) + (select count(*) from library_files)
  ) into out;
  return out;
end $$;

create table support_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null default auth.uid() references profiles (id) on delete cascade,
  category text not null check (category in ('sign_in', 'something_broken', 'access', 'question')),
  summary text not null check (length(summary) between 5 and 200),
  details text not null default '' check (length(details) <= 3000),
  page text not null default '' check (length(page) <= 200),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  staff_note text not null default '' check (length(staff_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
alter table support_requests enable row level security;
alter table support_requests force row level security;
create policy support_read on support_requests for select using (requester_id = auth.uid() or is_technical());
create policy support_insert on support_requests for insert
  with check (requester_id = auth.uid() and status = 'open' and staff_note = '');

create or replace function update_support_request(p_id uuid, p_status text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_technical() then raise exception 'technical staff only'; end if;
  if p_status not in ('open', 'in_progress', 'resolved') then raise exception 'unknown status'; end if;
  update support_requests set status = p_status, staff_note = left(coalesce(p_note, staff_note), 2000), updated_at = now(),
    resolved_at = case when p_status = 'resolved' then coalesce(resolved_at, now()) else null end
  where id = p_id;
  if not found then raise exception 'request not found'; end if;
end $$;

create or replace function on_support_request() returns trigger
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  for u in select user_id from staff_members where active and (technical or role in ('owner', 'admin')) and user_id <> new.requester_id loop
    perform notify(u, 'admin', 'New support request: ' || left(new.summary, 120), '', '/admin/operations#support', null, null, 'support:' || new.id);
  end loop;
  return null;
end $$;
create trigger notify_support after insert on support_requests for each row execute function on_support_request();

-- Personalized planning time ($99 tier: "Track the time involved").
create table planning_time (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null default auth.uid() references profiles (id),
  family_id uuid not null references families (id) on delete cascade,
  child_id uuid references children (id) on delete cascade,
  minutes int not null check (minutes between 1 and 600),
  note text not null default '' check (length(note) <= 300),
  worked_on date not null default current_date,
  created_at timestamptz not null default now(),
  check (child_id is null or child_family(child_id) = family_id)
);
alter table planning_time enable row level security;
alter table planning_time force row level security;
create policy planning_time_read on planning_time for select using (staff_family(family_id));
create policy planning_time_insert on planning_time for insert with check (staff_family(family_id) and staff_id = auth.uid());

-- The founders' business view. Counts, family names and staff names only:
-- no children's names or records.
create or replace function ops_center() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff_admin() then raise exception 'admins only'; end if;
  return jsonb_build_object(
    'pipeline', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (
        select status, count(*) n from inquiries group by status) x),
    'pipeline_flagged', (select count(*) from inquiries where flagged is not null and status in ('new', 'contacted')),
    'pipeline_recent', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
        select id, parent_name, status, created_at, flagged is not null flagged from inquiries
        where status not in ('enrolled', 'closed') order by created_at desc limit 8) x),
    'memberships', (select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (
        select case when m.status = 'past_due' and m.grace_until > now() then 'past_due_grace'
                    when m.status = 'past_due' then 'lapsed'
                    when m.cancel_at_period_end then 'cancel_scheduled'
                    else m.status::text end k, count(*) n
        from family_memberships m group by 1) x),
    'families_without_membership', (select count(*) from families f where not exists (
        select 1 from family_memberships m where m.family_id = f.id)),
    'plans', (select coalesce(jsonb_object_agg(plan_code, n), '{}'::jsonb) from (
        select plan_code, count(*) n from family_memberships where status in ('trialing', 'active', 'past_due') group by 1) x),
    'forms', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (
        select status, count(*) n from form_requests where status in ('open', 'draft', 'returned', 'submitted') group by 1) x),
    'forms_overdue', (select count(*) from form_requests where status in ('open', 'draft', 'returned') and due_on < current_date),
    'forms_oldest_waiting_days', (select coalesce(max(current_date - requested_at::date), 0) from form_requests
        where status in ('open', 'draft', 'returned')),
    'feedback', jsonb_build_object(
        'observations', (select count(*) from observations where reviewed_at is null),
        'checkins', (select count(*) from weekly_checkins where reviewed_at is null),
        'oldest_days', (select coalesce(max(current_date - d), 0) from (
            select created_at::date d from observations where reviewed_at is null
            union all select created_at::date from weekly_checkins where reviewed_at is null) x)),
    'content', (select coalesce(jsonb_agg(x order by x.collection nulls first), '[]'::jsonb) from (
        select coalesce(collection, 'library') collection,
               count(*) filter (where status = 'published') published,
               count(*) filter (where status = 'draft') draft,
               count(*) filter (where sample) sample
        from master_resources group by collection) x),
    'staff', (select coalesce(jsonb_agg(x order by x.name), '[]'::jsonb) from (
        select coalesce(p.display_name, 'Unnamed') name, s.role, s.technical, s.active,
               (select count(*) from staff_assignments a where a.staff_id = s.user_id and a.ended_at is null) families,
               exists (select 1 from ve_auth.mfa_factors f where f.user_id = s.user_id and f.verified_at is not null) mfa
        from staff_members s left join profiles p on p.id = s.user_id) x),
    'workload', (select coalesce(jsonb_agg(x order by x.family), '[]'::jsonb) from (
        select f.id, f.name family, m.plan_code,
               (select count(*) from children c where c.family_id = f.id) children,
               (select count(*) from resource_adaptations a join children c on c.id = a.child_id
                 where c.family_id = f.id and a.created_at > now() - interval '30 days') adaptations_30d,
               (select count(*) from weekly_plans w join children c on c.id = w.child_id
                 where c.family_id = f.id and w.published_at > now() - interval '30 days') plans_30d,
               (select coalesce(sum(minutes), 0) from planning_time t
                 where t.family_id = f.id and t.worked_on > current_date - 30) minutes_30d,
               (select count(*) from staff_assignments a where a.family_id = f.id and a.ended_at is null) staff
        from families f join family_memberships m on m.family_id = f.id
        where coalesce((select (p.entitlements ->> 'personal_adaptations')::boolean from membership_plans p where p.code = m.plan_code), false)) x),
    'support_open', (select count(*) from support_requests where status <> 'resolved'),
    'billing_30d', (select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb) from (
        select kind, count(*) n from billing_events where occurred_at > now() - interval '30 days' group by kind) x),
    'recoveries_waiting', (select count(*) from account_recoveries where approved_at is null and canceled_at is null
        and opened_at > now() - interval '7 days')
  );
end $$;

-- ============ Grants ============
alter table highlights enable row level security;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on notification_emails from authenticated;
revoke insert, update, delete on notifications from authenticated;
revoke insert, update, delete on billing_events from authenticated;
revoke insert, update, delete on account_recoveries from authenticated;
revoke update, delete on highlights from authenticated;
revoke update, delete on planning_time from authenticated;
revoke update, delete on support_requests from authenticated;
revoke all on all tables in schema public from anon;

revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;
grant execute on function
  attach_form_file(uuid, uuid, text, text, text), highlight_visible(highlights), mark_notifications_read(uuid[]),
  refresh_my_reminders(date), open_account_recovery(uuid, uuid, text, text), approve_account_recovery(uuid),
  cancel_account_recovery(uuid), membership_in_good_standing(uuid), family_entitlement(uuid, text),
  family_resources_allowed(), record_test_billing_event(uuid, text, text), request_cancellation(uuid),
  withdraw_cancellation(uuid), master_in_my_plans(uuid), publish_resource(uuid, publish_status), approve_resource(uuid),
  remove_highlight(uuid), attach_highlights(uuid, uuid[]), is_technical(), ops_health(), update_support_request(uuid, text, text),
  ops_center(), is_production()
  to authenticated;
-- Server and trigger only.
revoke execute on function
  notify(uuid, text, text, text, text, uuid, uuid, text, boolean), notify_admins(text, text, text, text, uuid),
  notify_family_staff(uuid, text, text, text, text, uuid), plan_viewers(uuid), form_answerers(form_requests),
  release_form_assignments(uuid, uuid, uuid), apply_billing_event(uuid, text, text, text, timestamptz, int, boolean, text)
  from public, anon, authenticated;
