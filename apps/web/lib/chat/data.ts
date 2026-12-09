import "server-only";
import { PLANS, PLAN_LIMITS, type Plan } from "@askwell/shared";
import { createServiceClient } from "../supabase";
import { HISTORY_LIMIT, MATCH_COUNT, type HistoryMessage } from "./prompt";

/** A database call failed. For logs only. */
export class ChatDataError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ChatDataError";
  }
}

type Db = ReturnType<typeof createServiceClient>;

export type ChatProject = { id: string; ownerId: string; plan: Plan; monthlyLimit: number };

/**
 * The project for a public key, with its owner's plan read from the database
 * (never from the client), or null for an unknown key.
 */
export async function findProjectByKey(db: Db, key: string): Promise<ChatProject | null> {
  const { data, error } = await db
    .from("projects")
    .select("id, owner_id, accounts(plan)")
    .eq("public_key", key)
    .maybeSingle();
  if (error) throw new ChatDataError("Could not read the project.", { cause: error });
  if (!data) return null;
  const plan = data.accounts?.plan;
  if (!plan || !(PLANS as readonly string[]).includes(plan)) {
    throw new ChatDataError(`Unknown plan "${String(plan)}" for a widget key.`);
  }
  return {
    id: data.id,
    ownerId: data.owner_id,
    plan: plan as Plan,
    monthlyLimit: PLAN_LIMITS[plan as Plan].messagesPerMonth,
  };
}

/** True if the conversation is in this project and was started by this visitor. */
export async function conversationBelongs(
  db: Db,
  {
    conversationId,
    projectId,
    visitorId,
  }: { conversationId: string; projectId: string; visitorId: string },
): Promise<boolean> {
  const { data, error } = await db
    .from("conversations")
    .select("id")
    .eq("id", conversationId)
    .eq("project_id", projectId)
    .eq("visitor_id", visitorId)
    .maybeSingle();
  if (error) throw new ChatDataError("Could not read the conversation.", { cause: error });
  return data !== null;
}

/** Counts one message against the monthly quota. False when the limit is reached. */
export async function consumeMessage(db: Db, project: ChatProject): Promise<boolean> {
  const { data, error } = await db.rpc("consume_message", {
    p_project_id: project.id,
    p_monthly_limit: project.monthlyLimit,
  });
  if (error) throw new ChatDataError("Could not count the message.", { cause: error });
  const row = Array.isArray(data) ? data[0] : data;
  return row?.accepted === true;
}

/** The last HISTORY_LIMIT messages of one conversation, oldest first. */
export async function readHistory(db: Db, conversationId: string): Promise<HistoryMessage[]> {
  const { data, error } = await db
    .from("messages")
    .select("role, body")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error) throw new ChatDataError("Could not read the history.", { cause: error });
  return (data ?? [])
    .filter((m): m is HistoryMessage => m.role === "visitor" || m.role === "bot")
    .map((m) => ({ role: m.role, body: m.body }))
    .reverse();
}

/** The top MATCH_COUNT chunks of ready sources in this project only. */
export async function matchChunks(
  db: Db,
  projectId: string,
  embedding: number[],
): Promise<string[]> {
  const { data, error } = await db.rpc("match_chunks", {
    p_project_id: projectId,
    p_query_embedding: JSON.stringify(embedding),
    p_match_count: MATCH_COUNT,
  });
  if (error) throw new ChatDataError("Could not search the documents.", { cause: error });
  return (data ?? []).map((c) => c.content);
}

/**
 * The same turn was already saved under this clientMessageId (unique_violation):
 * two identical requests raced. The caller returns the saved turn instead.
 */
export class DuplicateChatTurnError extends ChatDataError {
  constructor(options?: { cause?: unknown }) {
    super("This chat turn was already saved.", options);
    this.name = "DuplicateChatTurnError";
  }
}

const UNIQUE_VIOLATION = "23505";

/**
 * Stores the visitor message and the reply; creates the conversation on the first message.
 * With a clientMessageId, stores it on the visitor message and throws
 * DuplicateChatTurnError if that id was already saved.
 */
export async function saveChatTurn(
  db: Db,
  turn: {
    projectId: string;
    conversationId: string | undefined;
    visitorId: string;
    message: string;
    reply: string;
    clientMessageId?: string | undefined;
  },
): Promise<string> {
  const args = {
    p_project_id: turn.projectId,
    // The function takes null to start a new conversation; the generated type says string.
    p_conversation_id: (turn.conversationId ?? null) as string,
    p_visitor_id: turn.visitorId,
    p_visitor_message: turn.message,
    p_bot_reply: turn.reply,
  };
  // Without an id, the 5-arg overload, exactly as before.
  const { data, error } = turn.clientMessageId
    ? await db.rpc("save_chat_turn", { ...args, p_client_message_id: turn.clientMessageId })
    : await db.rpc("save_chat_turn", args);
  if (error?.code === UNIQUE_VIOLATION) throw new DuplicateChatTurnError({ cause: error });
  if (error || typeof data !== "string") {
    throw new ChatDataError("Could not save the chat turn.", { cause: error });
  }
  return data;
}

/**
 * The saved turn for a visitor message sent with this clientMessageId, or null.
 * Only a turn in this project, in a conversation of this visitor.
 */
export async function findChatTurn(
  db: Db,
  {
    projectId,
    visitorId,
    clientMessageId,
  }: { projectId: string; visitorId: string; clientMessageId: string },
): Promise<{ conversationId: string; reply: string } | null> {
  const { data, error } = await db.rpc("find_chat_turn", {
    p_project_id: projectId,
    p_visitor_id: visitorId,
    p_client_message_id: clientMessageId,
  });
  if (error) throw new ChatDataError("Could not look up the chat turn.", { cause: error });
  const row = Array.isArray(data) ? data[0] : data;
  return row ? { conversationId: row.conversation_id, reply: row.reply } : null;
}

/** How many widget conversations this owner has, across all their projects. */
export async function countOwnerConversations(db: Db, ownerId: string): Promise<number> {
  const { count, error } = await db
    .from("conversations")
    .select("id, projects!inner(owner_id)", { count: "exact", head: true })
    .eq("projects.owner_id", ownerId);
  if (error)
    throw new ChatDataError("Could not count the owner's conversations.", { cause: error });
  return count ?? 0;
}
