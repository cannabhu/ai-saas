-- Durable retry for orphaned Storage files (B1-T01; project.md §6.4, §7, §9).
--
-- When the server fails to delete a knowledge file from Storage (a reclaimed
-- reservation, or a deleted source), it records the key here instead of only
-- logging it. Later reserve and delete requests claim a few of the oldest rows with
-- claim_storage_cleanup() and retry them: a row is removed once the delete succeeds,
-- and kept with its attempt count and last error for inspection after the cap.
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

-- ---------------------------------------------------------------------------
-- claim_storage_cleanup: atomically takes up to p_limit of the oldest rows still
-- under p_max_attempts and counts the attempt in the database (attempts + 1, so two
-- requests never write the same count). The claim time (updated_at) is a lease:
-- a row claimed in the last p_lease_seconds is skipped, and FOR UPDATE SKIP LOCKED
-- skips rows another request is claiming right now, so concurrent requests don't
-- retry the same file. Rows never tried (attempts = 0) are eligible at once.
-- ---------------------------------------------------------------------------

create function public.claim_storage_cleanup(
  p_limit integer,
  p_max_attempts integer,
  p_lease_seconds integer
)
returns table (id uuid, bucket text, key text, attempts integer)
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
  if p_limit is null or p_limit < 0
    or p_max_attempts is null or p_max_attempts < 0
    or p_lease_seconds is null or p_lease_seconds < 0 then
    raise exception 'limits must be non-negative integers' using errcode = '22023';
  end if;

  return query
  with picked as (
    select c.id
    from public.storage_cleanup c
    where c.attempts < p_max_attempts
      and (c.attempts = 0 or c.updated_at <= now() - make_interval(secs => p_lease_seconds))
    order by c.created_at
    limit p_limit
    for update skip locked
  ),
  claimed as (
    update public.storage_cleanup c
    set attempts = c.attempts + 1, updated_at = now()
    from picked
    where c.id = picked.id
    returning c.id, c.bucket, c.key, c.attempts, c.created_at
  )
  select cl.id, cl.bucket, cl.key, cl.attempts
  from claimed cl
  order by cl.created_at;
end;
$$;

-- Supabase's default privileges let API roles execute new functions: revoke, then
-- grant service_role only.
revoke execute on function public.claim_storage_cleanup(integer, integer, integer)
from public, anon, authenticated, service_role;
grant execute on function public.claim_storage_cleanup(integer, integer, integer)
to service_role;
