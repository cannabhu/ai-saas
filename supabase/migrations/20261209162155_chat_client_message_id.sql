-- Chat retry (project.md §6.6): a chat request resent after a network drop
-- carries the same clientMessageId, so the route can return the saved reply
-- instead of counting and saving the turn twice.
--
-- Additive only. The live build keeps calling the 5-arg save_chat_turn; a
-- later PR drops it once no deployed code uses it.

-- ---------------------------------------------------------------------------
-- messages.client_message_id: set on the visitor row of a turn, when the
-- widget sent one. Unique, so a turn can't be saved twice under one id.
-- ---------------------------------------------------------------------------
alter table public.messages add column client_message_id uuid;

create unique index messages_client_message_id_key
  on public.messages (client_message_id)
  where client_message_id is not null;

-- ---------------------------------------------------------------------------
-- save_chat_turn (6 args): as the 5-arg version, and stores the id on the
-- visitor row. No default on p_client_message_id, so PostgREST picks the
-- overload by argument names. A duplicate id raises unique_violation (23505).
-- ---------------------------------------------------------------------------
create function public.save_chat_turn(
  p_project_id uuid,
  p_conversation_id uuid,
  p_visitor_id text,
  p_visitor_message text,
  p_bot_reply text,
  p_client_message_id uuid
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
  insert into public.messages (conversation_id, role, body, created_at, client_message_id)
  values
    (v_conversation_id, 'visitor', p_visitor_message, v_at, p_client_message_id),
    -- Always after the visitor message, so the thread sorts correctly.
    (v_conversation_id, 'bot', p_bot_reply, v_at + interval '1 microsecond', null);

  return v_conversation_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- find_chat_turn: the saved bot reply for a visitor message, by its
-- client id. Only when the conversation is in this project and belongs to
-- this visitor; otherwise no row.
-- ---------------------------------------------------------------------------
create function public.find_chat_turn(
  p_project_id uuid,
  p_visitor_id text,
  p_client_message_id uuid
)
returns table (conversation_id uuid, reply text)
language sql
stable
security invoker
set search_path = ''
as $$
  select v.conversation_id, b.body
  from public.messages v
  join public.conversations c on c.id = v.conversation_id
  join lateral (
    -- The bot reply is the first bot message after the visitor message.
    select m.body
    from public.messages m
    where m.conversation_id = v.conversation_id
      and m.role = 'bot'
      and m.created_at > v.created_at
    order by m.created_at
    limit 1
  ) b on true
  where v.client_message_id = p_client_message_id
    and v.role = 'visitor'
    and c.project_id = p_project_id
    and c.visitor_id = p_visitor_id;
$$;

-- ---------------------------------------------------------------------------
-- Grants: service_role only, like the other chat functions.
-- ---------------------------------------------------------------------------
revoke execute on function
  public.save_chat_turn(uuid, uuid, text, text, text, uuid),
  public.find_chat_turn(uuid, text, uuid)
from public, anon, authenticated, service_role;

grant execute on function
  public.save_chat_turn(uuid, uuid, text, text, text, uuid),
  public.find_chat_turn(uuid, text, uuid)
to service_role;
