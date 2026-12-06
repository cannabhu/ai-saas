import "server-only";
import {
  MESSAGE_ROLES,
  type ConversationSummary,
  type GetConversationResponse,
  type Message,
  type MessageRole,
} from "@askwell/shared";
import { getOwnedProject } from "../projects/get-owned-project";
import { createOwnerClient } from "../supabase";
import { toPreview } from "./preview";

/** The list shows the newest conversations only (no pagination this phase). */
export const CONVERSATION_LIST_LIMIT = 100;

/** Reading conversations failed (not "not found"). The message is for logs only. */
export class ConversationReadError extends Error {
  constructor(options?: { cause?: unknown }) {
    super("Could not read conversations.", options);
    this.name = "ConversationReadError";
  }
}

/** The role column is plain text in the database: anything else is a read error. */
function toRole(role: string): MessageRole {
  if ((MESSAGE_ROLES as readonly string[]).includes(role)) return role as MessageRole;
  throw new ConversationReadError({ cause: new Error(`Unknown message role "${role}".`) });
}

/**
 * The project's newest conversations, newest first, or null if the project doesn't
 * exist or belongs to someone else.
 *
 * Owner client only: RLS scopes every read. One query for the list: each row embeds
 * its message count and its first message (for the preview), so there's no query
 * per conversation.
 *
 * Throws `NotSignedInError` when signed out and `ConversationReadError` /
 * `ProjectReadError` on a failed read.
 */
export async function listConversations(projectId: string): Promise<ConversationSummary[] | null> {
  // RLS would return an empty list for another owner's project: check first so it's a 404.
  const project = await getOwnedProject(projectId);
  if (!project) return null;

  const owner = await createOwnerClient();
  const { data, error } = await owner
    .from("conversations")
    .select("id, visitor_id, created_at, messages(count), first:messages(body, created_at)")
    .eq("project_id", project.id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .order("created_at", { referencedTable: "first", ascending: true })
    .order("id", { referencedTable: "first", ascending: true })
    .limit(1, { referencedTable: "first" })
    .limit(CONVERSATION_LIST_LIMIT);
  if (error) throw new ConversationReadError({ cause: error });

  return data.map((row) => ({
    id: row.id,
    visitorId: row.visitor_id,
    preview: toPreview(row.first[0]?.body ?? ""),
    messageCount: row.messages[0]?.count ?? 0,
    createdAt: row.created_at,
  }));
}

/**
 * The conversation with its messages oldest first, or null if it doesn't exist or
 * belongs to someone else (RLS makes the two look the same).
 *
 * Throws `NotSignedInError` when signed out and `ConversationReadError` on a failed read.
 */
export async function getConversation(id: string): Promise<GetConversationResponse | null> {
  const owner = await createOwnerClient();
  const { data, error } = await owner
    .from("conversations")
    .select("id, project_id, visitor_id, created_at, messages(id, role, body, created_at)")
    .eq("id", id)
    .order("created_at", { referencedTable: "messages", ascending: true })
    .order("id", { referencedTable: "messages", ascending: true })
    .maybeSingle();
  if (error) throw new ConversationReadError({ cause: error });
  if (!data) return null;

  const messages: Message[] = data.messages.map((m) => ({
    id: m.id,
    role: toRole(m.role),
    body: m.body,
    createdAt: m.created_at,
  }));
  return {
    conversation: {
      id: data.id,
      projectId: data.project_id,
      visitorId: data.visitor_id,
      createdAt: data.created_at,
    },
    messages,
  };
}
