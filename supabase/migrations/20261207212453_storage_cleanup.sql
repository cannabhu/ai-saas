-- Durable retry for orphaned Storage files (B1-T01; project.md §6.4, §7, §9).
--
-- When the server fails to delete a knowledge file from Storage (a reclaimed
-- reservation, or a deleted source), it records the key here instead of only
-- logging it. Later reserve and delete requests retry the oldest rows: a row is
-- removed once the delete succeeds, and kept with its attempt count and last error
-- for inspection after the retry cap.
--
-- Server-only bookkeeping, never owner data: RLS on with no policies, so anon and
-- authenticated can't see or touch it even if a grant slipped in; only service_role
-- has privileges, and TRUNCATE is revoked from every API role (§9).

create table public.storage_cleanup (
  id uuid primary key default gen_random_uuid(),
  bucket text not null,
  key text not null unique,
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The retry takes the oldest rows still under the cap.
create index storage_cleanup_created_at_idx on public.storage_cleanup (created_at);

alter table public.storage_cleanup enable row level security;

-- Supabase's default privileges give API roles ALL on new tables: revoke
-- everything, then grant service_role exactly what the retry needs.
revoke all on table public.storage_cleanup from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.storage_cleanup to service_role;
