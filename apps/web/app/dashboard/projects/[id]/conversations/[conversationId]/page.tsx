import { notFound, unstable_rethrow } from "next/navigation";
import {
  conversationIdParamsSchema,
  projectIdParamsSchema,
  type GetConversationResponse,
} from "@askwell/shared";
import { ConversationThread } from "../../../../../../components/conversations/conversation-thread";
import { ErrorState } from "../../../../../../components/ui/error-state";
import { getConversation } from "../../../../../../lib/conversations";

type ConversationPageProps = { params: Promise<{ id: string; conversationId: string }> };

type Loaded = { ok: true; thread: GetConversationResponse | null } | { ok: false };

/** The conversation and its messages (owner client: RLS scopes the read). */
async function load(conversationId: string): Promise<Loaded> {
  try {
    return { ok: true, thread: await getConversation(conversationId) };
  } catch (error) {
    unstable_rethrow(error); // Next's own signals (dynamic rendering, redirects) must pass through.
    console.error("Conversation page: load failed", error);
    return { ok: false };
  }
}

/**
 * One conversation. Missing, another owner's, or in another project (the URL's
 * project id doesn't match) → 404.
 */
export default async function ConversationPage({ params }: ConversationPageProps) {
  const { id, conversationId } = await params;
  const project = projectIdParamsSchema.safeParse({ id });
  const conversation = conversationIdParamsSchema.safeParse({ id: conversationId });
  if (!project.success || !conversation.success) notFound();

  const loaded = await load(conversation.data.id);
  if (!loaded.ok) {
    return (
      <ErrorState
        title="We couldn't load this conversation"
        description="Please reload the page. If it keeps happening, try again in a few minutes."
      />
    );
  }
  const { thread } = loaded;
  if (!thread || thread.conversation.projectId !== project.data.id) notFound();
  return <ConversationThread {...thread} now={new Date()} />;
}
