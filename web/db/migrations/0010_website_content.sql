-- Website management: owners and admins edit the public website's words and
-- founder photos, with drafts, publishing and a history they can restore.
--
-- 1. One row per editable section. "published" is what visitors see; "draft"
--    is work in progress. A section with neither shows the wording built into
--    the app (web/content/site.ts), so an empty database is a working website.
-- 2. Nobody writes these tables directly. Changes go through the functions
--    below, which check the role, refuse to overwrite somebody else's newer
--    draft, keep every published version and write to the audit log.
-- 3. The public server reads published content only, through functions no
--    signed-in person can call.
-- 4. Prices can't be published until every membership plan is confirmed.

create table site_sections (
  key text primary key check (key in ('home', 'learn', 'how_it_works', 'founders', 'sample_activities', 'announcement', 'faqs', 'memberships')),
  draft jsonb check (draft is null or (jsonb_typeof(draft) = 'object' and pg_column_size(draft) < 200000)),
  draft_by uuid references profiles (id) on delete set null,
  draft_at timestamptz,
  published jsonb,
  published_by uuid references profiles (id) on delete set null,
  published_at timestamptz,
  version int not null default 0,
  -- Goes up with every change, so an editor opened earlier can't overwrite newer work.
  rev int not null default 0
);

create table site_revisions (
  id uuid primary key default gen_random_uuid(),
  section text not null references site_sections (key),
  version int not null,
  content jsonb not null,
  published_by uuid references profiles (id) on delete set null,
  published_at timestamptz not null default now(),
  unique (section, version)
);

create table site_images (
  id uuid primary key,
  storage_path text not null unique check (storage_path ~ '^site/[0-9a-f-]{36}\.jpg$'),
  uploaded_by uuid default auth.uid() references profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Current draft revision, locked for the rest of the transaction.
create or replace function lock_site_section(p_key text, p_rev int) returns site_sections
language plpgsql security definer set search_path = public as $$
declare r site_sections%rowtype;
begin
  if not is_staff_admin() then raise exception 'only an owner or admin can change the website'; end if;
  insert into site_sections (key) values (p_key) on conflict do nothing;
  select * into r from site_sections where key = p_key for update;
  if r.rev <> p_rev then
    raise exception 'someone else changed this section while you were editing. Copy anything you want to keep, then reload the page to see their version';
  end if;
  return r;
end $$;

create or replace function save_site_draft(p_key text, p_content jsonb, p_rev int) returns int
language plpgsql security definer set search_path = public as $$
declare r site_sections%rowtype;
begin
  r := lock_site_section(p_key, p_rev);
  update site_sections set draft = p_content, draft_by = auth.uid(), draft_at = now(), rev = rev + 1 where key = p_key;
  insert into audit_log (actor_id, action, entity, entity_id, details) values (auth.uid(), 'draft', 'site_sections', p_key, '{}'::jsonb);
  return r.rev + 1;
end $$;

create or replace function discard_site_draft(p_key text, p_rev int) returns int
language plpgsql security definer set search_path = public as $$
declare r site_sections%rowtype;
begin
  r := lock_site_section(p_key, p_rev);
  update site_sections set draft = null, draft_by = null, draft_at = null, rev = rev + 1 where key = p_key;
  insert into audit_log (actor_id, action, entity, entity_id, details) values (auth.uid(), 'discard', 'site_sections', p_key, '{}'::jsonb);
  return r.rev + 1;
end $$;

create or replace function publish_site_section(p_key text, p_rev int) returns int
language plpgsql security definer set search_path = public as $$
declare r site_sections%rowtype;
begin
  r := lock_site_section(p_key, p_rev);
  if r.draft is null then raise exception 'there is no draft to publish'; end if;
  if r.draft::text ~* '[$€£]\s*[0-9]|[0-9]\s*(dollars|usd)\M'
     and (not exists (select 1 from membership_plans) or exists (select 1 from membership_plans where not confirmed)) then
    raise exception 'this mentions a price. Prices can''t go on the website until the membership plans are confirmed. Your draft is saved';
  end if;
  insert into site_revisions (section, version, content, published_by) values (p_key, r.version + 1, r.draft, auth.uid());
  update site_sections set published = r.draft, published_by = auth.uid(), published_at = now(), version = r.version + 1,
    draft = null, draft_by = null, draft_at = null, rev = rev + 1 where key = p_key;
  insert into audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'publish', 'site_sections', p_key, jsonb_build_object('version', r.version + 1));
  return r.version + 1;
end $$;

-- What visitors see. Server only: no signed-in or anonymous role may call these.
create or replace function published_site_content() returns table (key text, content jsonb)
language sql stable security definer set search_path = public as $$
  select s.key, s.published from site_sections s where s.published is not null
$$;

-- A photo is public only while a published section uses it.
create or replace function published_site_image(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select i.storage_path from site_images i
  where i.id = p_id and exists (select 1 from site_sections s where s.published::text like '%image:' || i.id::text || '%')
$$;

-- ---------- Access ----------
do $$
declare t text;
begin
  foreach t in array array['site_sections', 'site_revisions', 'site_images'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
    execute format('create policy %1$s_read on %1$I for select using (is_staff_admin())', t);
  end loop;
end $$;
grant insert on site_images to authenticated;
create policy site_images_add on site_images for insert with check (is_staff_admin() and uploaded_by = auth.uid());

revoke execute on function lock_site_section(text, int), save_site_draft(text, jsonb, int), discard_site_draft(text, int),
  publish_site_section(text, int), published_site_content(), published_site_image(uuid) from public, anon, authenticated;
grant execute on function save_site_draft(text, jsonb, int), discard_site_draft(text, int), publish_site_section(text, int) to authenticated;
