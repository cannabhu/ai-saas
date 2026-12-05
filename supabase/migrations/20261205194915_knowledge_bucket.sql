-- Private Storage bucket for knowledge files (project.md §3, §6.4, §9 File upload).
--
-- * Private: no public URLs. Files are read with the service client only.
-- * Size and types match packages/shared: MAX_KNOWLEDGE_FILE_BYTES (10 MB) and
--   KNOWLEDGE_FILE_TYPES (pdf, md, txt). Storage enforces both on every upload,
--   including uploads through a signed upload URL.
-- * No policies on storage.objects for anon or authenticated, so with RLS on they
--   can't list, read, upload or delete anything here. service_role bypasses RLS:
--   the server creates one-time signed upload URLs, downloads files to process
--   them, and deletes them.
-- * Object keys are `<project_id>/<source_id>/<file name>` (set by the upload-url route).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'knowledge',
  'knowledge',
  false,
  10485760,
  array['application/pdf', 'text/markdown', 'text/plain']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
