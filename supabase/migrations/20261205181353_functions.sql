-- Limit and chat functions (project.md §7). Routes call them through rpc().
--
-- * Every function is SECURITY INVOKER with search_path = ''.
-- * Plan limits come in as parameters, from PLAN_LIMITS in packages/shared.
--   No plan limit is written in SQL.
-- * Only service_role may execute them, except owner_activity (authenticated, RLS applies).
-- * Errors the route maps to an API error raise with the ErrorCode as the message:
--     not_found  (errcode P0002)  the project or conversation doesn't exist here
--     plan_limit (errcode P0001)  create_project past max_projects
--   reserve_knowledge_source and consume_message report a refusal in their result
--   instead of raising, so their other work (reclaiming, counting) is kept.

-- ---------------------------------------------------------------------------
-- create_project: one row per project, under a lock on the owner's account.
-- ---------------------------------------------------------------------------
create function public.create_project(p_owner_id text, p_name text, p_max_projects integer)
returns public.projects
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_count integer;
  v_project public.projects;
begin
  if p_max_projects is null or p_max_projects < 0 then
    raise exception 'max_projects must be a non-negative integer' using errcode = '22023';
  end if;

  -- The account normally exists (Clerk webhook); create it as Free if it doesn't yet,
  -- then lock it so two concurrent calls for one owner run one after the other.
  insert into public.accounts (clerk_user_id) values (p_owner_id)
  on conflict (clerk_user_id) do nothing;
  perform 1 from public.accounts a where a.clerk_user_id = p_owner_id for update;

  select count(*) into v_count from public.projects p where p.owner_id = p_owner_id;
  if v_count >= p_max_projects then
    raise exception 'plan_limit' using errcode = 'P0001',
      detail = format('%s of %s projects used', v_count, p_max_projects);
  end if;

  insert into public.projects (owner_id, name, public_key, period_start)
  values (
    p_owner_id,
    p_name,
    -- pk_ + 64 hex characters from two random UUIDs (244 random bits).
    'pk_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
    date_trunc('month', now(), 'UTC')
  )
  returning * into v_project;

  -- Column defaults match DEFAULT_WIDGET_CONFIG in packages/shared.
  insert into public.widget_configs (project_id) values (v_project.id);

  return v_project;
end;
$$;

-- ---------------------------------------------------------------------------
-- reserve_knowledge_source: reclaim stale uploads, check the limit, reserve.
-- ---------------------------------------------------------------------------
create function public.reserve_knowledge_source(
  p_project_id uuid,
  p_title text,
  p_type text,
  p_storage_key text,
  p_max_sources integer
)
returns table (accepted boolean, source_id uuid, reclaimed_storage_keys text[])
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_reclaimed text[];
  v_count integer;
  v_source_id uuid;
begin
  if p_max_sources is null or p_max_sources < 0 then
    raise exception 'max_sources must be a non-negative integer' using errcode = '22023';
  end if;

  perform 1 from public.projects p where p.id = p_project_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  -- Uploads not finalized within 2 hours give their slot back (§6.4).
  -- The route deletes the returned files from Storage.
  with reclaimed as (
    delete from public.knowledge_sources s
    where s.project_id = p_project_id
      and s.status = 'uploading'
      and s.created_at < now() - interval '2 hours'
    returning s.storage_key
  )
  select coalesce(array_agg(r.storage_key) filter (where r.storage_key is not null), '{}')
  into v_reclaimed
  from reclaimed r;

  select count(*) into v_count from public.knowledge_sources s where s.project_id = p_project_id;
  if v_count >= p_max_sources then
    return query select false, null::uuid, v_reclaimed;
    return;
  end if;

  insert into public.knowledge_sources (project_id, title, type, storage_key, status)
  values (
    p_project_id,
    p_title,
    p_type,
    p_storage_key,
    case when p_type = 'text' then 'processing' else 'uploading' end
  )
  returning id into v_source_id;

  return query select true, v_source_id, v_reclaimed;
end;
$$;

-- ---------------------------------------------------------------------------
-- consume_message: count one visitor message, resetting on a new month.
-- ---------------------------------------------------------------------------
create function public.consume_message(p_project_id uuid, p_monthly_limit integer)
returns table (accepted boolean, messages_used integer)
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_month timestamptz := date_trunc('month', now(), 'UTC');
  v_used integer;
begin
  if p_monthly_limit is null or p_monthly_limit < 0 then
    raise exception 'monthly_limit must be a non-negative integer' using errcode = '22023';
  end if;

  -- One statement: the row lock taken by UPDATE makes concurrent calls re-check
  -- the WHERE clause against the latest count, so they can't both pass at the limit.
  update public.projects p
  set
    messages_used = case when p.period_start < v_month then 1 else p.messages_used + 1 end,
    period_start = greatest(p.period_start, v_month)
  where p.id = p_project_id
    and (case when p.period_start < v_month then 0 else p.messages_used end) < p_monthly_limit
  returning p.messages_used into v_used;

  if found then
    return query select true, v_used;
    return;
  end if;

  select case when p.period_start < v_month then 0 else p.messages_used end
  into v_used
  from public.projects p
  where p.id = p_project_id;

  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  return query select false, v_used;
end;
$$;

-- ---------------------------------------------------------------------------
-- save_chat_turn: store the visitor message and the bot reply.
-- ---------------------------------------------------------------------------
create function public.save_chat_turn(
  p_project_id uuid,
  p_conversation_id uuid,
  p_visitor_id text,
  p_visitor_message text,
  p_bot_reply text
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_conversation_id uuid := p_conversation_id;
  v_at timestamptz;
begin
  if v_conversation_id is null then
    insert into public.conversations (project_id, visitor_id)
    values (p_project_id, p_visitor_id)
    returning id into v_conversation_id;
  else
    -- The conversation must be in this project and started by this visitor.
    perform 1 from public.conversations c
    where c.id = v_conversation_id
      and c.project_id = p_project_id
      and c.visitor_id = p_visitor_id;
    if not found then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;

  v_at := clock_timestamp();
  insert into public.messages (conversation_id, role, body, created_at)
  values
    (v_conversation_id, 'visitor', p_visitor_message, v_at),
    -- Always after the visitor message, so the thread sorts correctly.
    (v_conversation_id, 'bot', p_bot_reply, v_at + interval '1 microsecond');

  return v_conversation_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- match_chunks: nearest chunks of ready sources, in one project only.
-- ---------------------------------------------------------------------------
create function public.match_chunks(
  p_project_id uuid,
  p_query_embedding extensions.vector(1536),
  p_match_count integer
)
returns table (id uuid, source_id uuid, content text, similarity double precision)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c.id,
    c.source_id,
    c.content,
    1 - (c.embedding operator(extensions.<=>) p_query_embedding) as similarity
  from public.knowledge_chunks c
  join public.knowledge_sources s on s.id = c.source_id and s.project_id = c.project_id
  where c.project_id = p_project_id
    and s.status = 'ready'
  order by c.embedding operator(extensions.<=>) p_query_embedding
  limit least(greatest(coalesce(p_match_count, 0), 0), 50);
$$;

-- ---------------------------------------------------------------------------
-- owner_activity: dashboard numbers for the caller's projects (RLS applies).
-- ---------------------------------------------------------------------------
create function public.owner_activity()
returns table (
  project_id uuid,
  name text,
  messages_used integer,
  period_start timestamptz,
  knowledge_sources integer,
  conversations integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.id,
    p.name,
    -- A project nobody has messaged since the month turned has used 0 this month.
    case when p.period_start < date_trunc('month', now(), 'UTC') then 0 else p.messages_used end,
    greatest(p.period_start, date_trunc('month', now(), 'UTC')),
    (select count(*)::integer from public.knowledge_sources s where s.project_id = p.id),
    (select count(*)::integer from public.conversations c where c.project_id = p.id)
  from public.projects p
  order by p.created_at;
$$;

-- ---------------------------------------------------------------------------
-- Grants. Supabase's default privileges let API roles execute new functions,
-- so revoke first, then grant exactly one role each.
-- ---------------------------------------------------------------------------

revoke execute on function
  public.create_project(text, text, integer),
  public.reserve_knowledge_source(uuid, text, text, text, integer),
  public.consume_message(uuid, integer),
  public.save_chat_turn(uuid, uuid, text, text, text),
  public.match_chunks(uuid, extensions.vector, integer),
  public.owner_activity()
from public, anon, authenticated, service_role;

grant execute on function
  public.create_project(text, text, integer),
  public.reserve_knowledge_source(uuid, text, text, text, integer),
  public.consume_message(uuid, integer),
  public.save_chat_turn(uuid, uuid, text, text, text),
  public.match_chunks(uuid, extensions.vector, integer)
to service_role;

grant execute on function public.owner_activity() to authenticated;
