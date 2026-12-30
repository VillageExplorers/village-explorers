-- SUPABASE ONLY. The private bucket takes files up to 20 MB, and Word, Excel
-- and PowerPoint files. It stays private, with no policies (0001_storage.sql).
update storage.buckets
set file_size_limit = 20971520,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation']
where id = 'family-files';
