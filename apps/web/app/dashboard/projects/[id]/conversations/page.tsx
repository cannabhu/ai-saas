import { notFound, unstable_rethrow } from "next/navigation";
import { projectIdParamsSchema, type ConversationSummary } from "@askwell/shared";
import { ConversationList } from "../../../../../components/conversations/conversation-list";
import { ErrorState } from "../../../../../components/ui/error-state";
import { listConversations } from "../../../../../lib/conversations";

type ConversationsPageProps = { params: Promise<{ id: string }> };

type Loaded = { ok: true; conversations: ConversationSummary[] | null } | { ok: false };

/** The project's conversations (owner client: RLS scopes the read). */
async function load(projectId: string): Promise<Loaded> {
  try {
    return { ok: true, conversations: await listConversations(projectId) };
  } catch (error) {
    unstable_rethrow(error); // Next's own signals (dynamic rendering, redirects) must pass through.
    console.error("Conversations page: load failed", error);
    return { ok: false };
  }
}

/** Conversations: chats from the widget, newest first. The layout already 404s projects the owner doesn't own. */
export default async function ConversationsPage({ params }: ConversationsPageProps) {
  const parsed = projectIdParamsSchema.safeParse(await params);
  if (!parsed.success) notFound();

  const loaded = await load(parsed.data.id);
  if (!loaded.ok) {
    return (
      <ErrorState
        title="We couldn't load your conversations"
        description="Please reload the page. If it keeps happening, try again in a few minutes."
      />
    );
  }
  if (!loaded.conversations) notFound();
  return (
    <ConversationList
      projectId={parsed.data.id}
      conversations={loaded.conversations}
      now={new Date()}
    />
  );
}
