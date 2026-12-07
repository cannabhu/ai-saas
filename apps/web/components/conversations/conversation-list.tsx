import Link from "next/link";
import type { ConversationSummary } from "@askwell/shared";
import { projectHref } from "../dashboard/project-path";
import { Reveal } from "../motion";
import { buttonClasses } from "../ui/button";
import { EmptyState } from "../ui/empty-state";
import { Panel } from "../ui/panel";
import { RefreshButton } from "./refresh-button";
import { formatDateTime, formatRelativeTime } from "./relative-time";

/** Masks chat text in PostHog session replays (product owner decision). */
export const NO_CAPTURE = "ph-no-capture";

const ChatIcon = (
  <svg
    viewBox="0 0 24 24"
    className="size-5"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
  </svg>
);

export function conversationHref(projectId: string, conversationId: string): string {
  return `${projectHref(projectId, "conversations")}/${encodeURIComponent(conversationId)}`;
}

type ConversationListProps = {
  projectId: string;
  conversations: ConversationSummary[];
  /** When the page rendered, for relative times. */
  now: Date;
};

/** A project's conversations, newest first. Previews are plain text, never HTML. */
export function ConversationList({ projectId, conversations, now }: ConversationListProps) {
  return (
    <section aria-labelledby="conversations-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="conversations-heading" className="text-lg font-semibold tracking-tight">
            Conversations
          </h2>
          <p className="text-sm text-muted">
            Chats from your widget, newest first. Press Refresh to see new ones.
          </p>
        </div>
        <RefreshButton />
      </div>

      {conversations.length === 0 ? (
        <EmptyState
          title="No conversations yet"
          description="When visitors chat with your widget, each conversation shows up here, newest first. Install the widget to get started."
          icon={ChatIcon}
          action={
            <Link href={projectHref(projectId, "install")} className={buttonClasses("primary")}>
              Install the widget
            </Link>
          }
        />
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Conversations">
          {conversations.map((c, index) => (
            <li key={c.id}>
              <Reveal delay={Math.min(index, 6) * 40}>
                <Panel
                  as={Link}
                  href={conversationHref(projectId, c.id)}
                  className="group flex items-start gap-3 p-4 transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span
                    aria-hidden="true"
                    className="flex size-9 shrink-0 items-center justify-center rounded-pill border border-border bg-surface text-muted"
                  >
                    {ChatIcon}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span
                      className={`${NO_CAPTURE} line-clamp-2 text-sm font-medium break-words`}
                      data-testid="conversation-preview"
                    >
                      {c.preview || "(empty message)"}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      <span className="rounded-pill border border-border px-2 py-0.5 tabular-nums">
                        {c.messageCount} message{c.messageCount === 1 ? "" : "s"}
                      </span>
                      <time dateTime={c.createdAt} title={formatDateTime(c.createdAt)}>
                        {formatRelativeTime(c.createdAt, now)}
                      </time>
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="self-center text-muted transition-transform motion-safe:group-hover:translate-x-0.5"
                  >
                    →
                  </span>
                </Panel>
              </Reveal>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
