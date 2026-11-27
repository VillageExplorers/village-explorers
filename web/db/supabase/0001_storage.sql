-- SUPABASE ONLY. Applied by scripts/hosted/migrate.mjs after db/migrations.
--
-- One private bucket for every family file (photos, learning packets,
-- consent forms, family documents). Paths are
--   <family id>/<child id or "family">/<random id>.<jpg|png|webp|pdf>
--
-- The bucket gets NO storage.objects policies on purpose. With row-level
-- security on and no policy, the anon and authenticated roles can't list,
-- read, upload or delete anything, even with a valid Supabase session. Only
-- the app's server (service role) reaches the bucket, after the database has
-- decided under RLS that the person may see the document, and it hands out
-- signed URLs that expire after 60 seconds.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('family-files', 'family-files', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Fail the migration if anyone has added a policy that opens this bucket.
do $$
begin
  if exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and (qual ilike '%family-files%' or with_check ilike '%family-files%')
  ) then
    raise exception 'storage.objects has a policy mentioning family-files; this bucket must stay server-only';
  end if;
end $$;
