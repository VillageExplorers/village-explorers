-- Steadier uploads, and fillable versions of uploaded documents.
--
-- 1. A file arrives in small numbered parts, so a dropped connection costs one
--    part, not the whole file, and no single request is too big for the host.
--    Parts belong to the person uploading, are read once by the form that uses
--    them, and are deleted with it. Leftovers go after a day.
-- 2. Word, Excel and PowerPoint files are accepted beside PDFs and images.
-- 3. Forms gain pick-one, pick-any, section heading and note entries, so a
--    document can be rebuilt as a form without losing its instructions.

-- ============ 1. Uploads in progress ============
create table upload_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references profiles (id) on delete cascade,
  filename text not null check (length(filename) between 1 and 200),
  size int not null check (size between 1 and 20971520),
  created_at timestamptz not null default now()
);
create index on upload_sessions (user_id, created_at);
create table upload_parts (
  upload_id uuid not null references upload_sessions (id) on delete cascade,
  n int not null check (n between 0 and 19),
  bytes bytea not null check (length(bytes) between 1 and 1048576),
  primary key (upload_id, n)
);

do $$
declare t text;
begin
  foreach t in array array['upload_sessions', 'upload_parts'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
    execute format('grant select, delete on %I to authenticated', t);
  end loop;
end $$;
-- Nobody, staff included, can see somebody else's unfinished upload.
create policy uploads_own on upload_sessions for select using (user_id = auth.uid());
create policy uploads_drop on upload_sessions for delete using (user_id = auth.uid());
create policy upload_parts_own on upload_parts for select using (
  exists (select 1 from upload_sessions u where u.id = upload_id and u.user_id = auth.uid()));

create or replace function start_upload(p_filename text, p_size int) returns uuid
language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'sign in required'; end if;
  delete from upload_sessions where created_at < now() - interval '1 day';
  if (select count(*) >= 30 or coalesce(sum(size), 0) + p_size > 209715200 from upload_sessions where user_id = auth.uid()) then
    raise exception 'too many uploads are waiting. Save or remove some files first';
  end if;
  insert into upload_sessions (user_id, filename, size) values (auth.uid(), left(p_filename, 200), p_size) returning id into new_id;
  return new_id;
end $$;

-- Sending the same part again replaces it, so a retry is always safe.
create or replace function put_upload_part(p_upload uuid, p_n int, p_bytes bytea) returns void
language plpgsql security definer set search_path = public as $$
declare u upload_sessions%rowtype;
begin
  select * into u from upload_sessions where id = p_upload and user_id = auth.uid();
  if not found then raise exception 'upload not found'; end if;
  if p_n < 0 or p_n * 1048576 >= u.size or length(p_bytes) <> least(1048576, u.size - p_n * 1048576) then
    raise exception 'that part does not fit this file';
  end if;
  insert into upload_parts (upload_id, n, bytes) values (p_upload, p_n, p_bytes)
  on conflict (upload_id, n) do update set bytes = excluded.bytes;
end $$;

revoke execute on function start_upload(text, int), put_upload_part(uuid, int, bytea) from public, anon;
grant execute on function start_upload(text, int), put_upload_part(uuid, int, bytea) to authenticated;

-- ============ 2. File types ============
create or replace function allowed_file_type(p_type text) returns boolean
language sql immutable set search_path = public as $$
  select p_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation')
$$;
revoke execute on function allowed_file_type(text) from public, anon;
grant execute on function allowed_file_type(text) to authenticated;

alter table library_files drop constraint library_files_content_type_check;
alter table library_files add constraint library_files_content_type_check check (allowed_file_type(content_type));
alter table library_files drop constraint library_files_storage_path_check;
alter table library_files add constraint library_files_storage_path_check
  check (storage_path ~ '^library/[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|png|jpg|webp|docx|xlsx|pptx)$');

create or replace function attach_form_file(p_request uuid, p_id uuid, p_path text, p_filename text, p_type text) returns void
language plpgsql security definer set search_path = public as $$
declare r form_requests%rowtype;
begin
  select * into r from form_requests where id = p_request;
  if not found or not can_answer_form(r) then raise exception 'form not found'; end if;
  if r.status not in ('open', 'draft', 'returned') then raise exception 'this form is not waiting for answers'; end if;
  if (select count(*) from documents where form_request_id = r.id) >= 20 then raise exception 'too many files on this form'; end if;
  if not allowed_file_type(p_type) then raise exception 'file type not allowed'; end if;
  insert into documents (id, family_id, child_id, kind, storage_path, filename, content_type, uploaded_by,
                         share_with_caregivers, form_request_id, form_submitted)
  values (p_id, r.family_id, r.child_id, 'family_document', p_path, left(p_filename, 120), p_type, auth.uid(), false, r.id, false);
end $$;

-- ============ 3. Forms made from documents ============
-- The name of the document a form was made from, shown to the team only.
alter table form_templates add column source_filename text check (length(source_filename) <= 200);

create or replace function valid_form_fields(f jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(f) = 'array' and jsonb_array_length(f) between 1 and 80 and not exists (
    select 1 from jsonb_array_elements(f) e
    where coalesce(e ->> 'key', '') !~ '^[a-z][a-z0-9_]{0,39}$'
       or length(coalesce(e ->> 'label', '')) not between 2 and (case when e ->> 'type' = 'note' then 2000 else 200 end)
       or coalesce(e ->> 'type', '') not in ('text', 'long_text', 'yes_no', 'date', 'file', 'choice', 'checks', 'heading', 'note')
       or (e ->> 'type' in ('choice', 'checks') and not (case when jsonb_typeof(e -> 'options') = 'array' then
             jsonb_array_length(e -> 'options') between 1 and 20 and not exists (
               select 1 from jsonb_array_elements(e -> 'options') o
               where jsonb_typeof(o) <> 'string' or length(o #>> '{}') not between 1 and 200 or o #>> '{}' ~ '[\n\r]')
             else false end)))
  -- At least one entry has to be something to answer.
  and exists (select 1 from jsonb_array_elements(f) e where e ->> 'type' not in ('heading', 'note'))
  and (select count(distinct e ->> 'key') = count(*) from jsonb_array_elements(f) e)
$$;
alter table form_templates drop constraint form_templates_fields_check;

create or replace function clean_answers(r form_requests, p_answers jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(k, p_answers -> k), '{}'::jsonb)
  from jsonb_array_elements(r.fields) e, lateral (select e ->> 'key' k, e ->> 'type' ty) x
  where ty not in ('heading', 'note') and p_answers ? k and length(p_answers ->> k) <= 5000
    and (ty <> 'file' or exists (
          select 1 from documents d where d.form_request_id = r.id and d.id::text = p_answers ->> k))
    -- Pick-any answers are one choice per line; every line must be a choice on the form.
    and (ty not in ('choice', 'checks') or not exists (
          select 1 from unnest(case when ty = 'checks' then string_to_array(p_answers ->> k, E'\n') else array[p_answers ->> k] end) v
          where not (e -> 'options') ? v))
$$;
