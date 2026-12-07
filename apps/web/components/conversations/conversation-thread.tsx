import Link from "next/link";
import type { GetConversationResponse } from "@askwell/shared";
import { projectHref } from "../dashboard/project-path";
import { buttonClasses } from "../ui/button";
import { cn } from "../ui/cn";
import { Panel } from "../ui/panel";
import { NO_CAPTURE } from "./conversation-list";
import { RefreshButton } from "./refresh-button";
import { formatDateTime, formatRelativeTime } from "./relative-time";

const ROLE_LABELS = { visitor: "Visitor", bot: "Bot" } as const;

/** A small round marker beside each message: "V" for the visitor, "B" for the bot. */
function Avatar({ bot }: { bot: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-pill text-[0.6875rem] font-semibold",
        bot ? "bg-primary text-primary-foreground" : "border border-border-strong bg-surface",
      )}
    >
      {bot ? "B" : "V"}
    </span>
  );
}

type ConversationThreadProps = GetConversationResponse & { now: Date };

/**
 * One conversation, oldest message first. Visitor messages sit left on glass, bot
 * replies right in solid black. Bodies render as text (React escapes them), never HTML.
 */
export function ConversationThread({ conversation, messages, now }: ConversationThreadProps) {
  return (
    <section aria-labelledby="thread-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={projectHref(conversation.projectId, "conversations")}
          className={buttonClasses("ghost", "sm", "-ml-3")}
        >
          ← All conversations
        </Link>
        <RefreshButton />
      </div>

      <div className="min-w-0">
        <h2 id="thread-heading" className="text-lg font-semibold tracking-tight">
          Conversation
        </h2>
        <p className="text-sm break-words text-muted">
          Visitor <span className="break-all">{conversation.visitorId}</span> · started{" "}
          <time dateTime={conversation.createdAt} title={formatDateTime(conversation.createdAt)}>
            {formatRelativeTime(conversation.createdAt, now)}
          </time>
        </p>
      </div>

      <Panel className="p-3 sm:p-5">
        {messages.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">This conversation has no messages.</p>
        ) : (
          <ol className="flex flex-col gap-4" aria-label="Messages">
            {messages.map((m) => {
              const bot = m.role === "bot";
              return (
                <li
                  key={m.id}
                  data-role={m.role}
                  className={cn("flex items-end gap-2", bot ? "flex-row-reverse" : "flex-row")}
                >
                  <Avatar bot={bot} />
                  <div
                    className={cn(
                      "flex max-w-[85%] min-w-0 flex-col gap-1 sm:max-w-[75%]",
                      bot ? "items-end" : "items-start",
                    )}
                  >
                    <span className="text-xs font-medium text-muted">
                      {ROLE_LABELS[m.role]}
                      <span aria-hidden="true"> · </span>
                      <time dateTime={m.createdAt} title={formatDateTime(m.createdAt)}>
                        {formatRelativeTime(m.createdAt, now)}
                      </time>
                    </span>
                    <p
                      data-testid="message-body"
                      className={cn(
                        NO_CAPTURE,
                        "max-w-full rounded-panel px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words",
                        bot
                          ? "rounded-br-sm bg-primary text-primary-foreground"
                          : "rounded-bl-sm border border-border bg-glass-strong text-foreground",
                      )}
                    >
                      {m.body}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Panel>
    </section>
  );
}
