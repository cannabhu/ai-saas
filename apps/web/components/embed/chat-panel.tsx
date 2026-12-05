"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { APP_NAME, MAX_MESSAGE_LENGTH, type WidgetConfig } from "@askwell/shared";
import { cn } from "../ui/cn";
import { ChatError, getReply as defaultGetReply } from "./chat-client";
import { loadConversationId, saveConversationId } from "./conversation-store";
import { friendlyError } from "./friendly-errors";
import { createParentBridge, type ParentBridge } from "./parent-bridge";
import { uuid } from "./uuid";
import { getVisitorId } from "./visitor-id";

/** Show the characters-left counter once the message is this close to the limit. */
export const COUNTER_THRESHOLD = 100;

type ChatMessage = { id: string; role: "visitor" | "bot"; body: string; error?: boolean };

export type ChatPanelProps = {
  publicKey: string;
  /** The host page's origin, already validated. Null: no postMessage at all. */
  parentOrigin: string | null;
  config: WidgetConfig;
  /** Injectable for tests; defaults to POST /api/widget/chat. */
  getReply?: typeof defaultGetReply;
};

export function ChatPanel({
  publicKey,
  parentOrigin,
  config,
  getReply = defaultGetReply,
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const conversationId = useRef<string | undefined>(undefined);
  const visitorId = useRef<string | null>(null);
  const hidden = useRef(false);
  const unread = useRef(0);
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // Browser-only (window), so created in an effect, never during server rendering.
  const bridge = useRef<ParentBridge | null>(null);

  useEffect(() => {
    const id = getVisitorId();
    visitorId.current = id;
    conversationId.current = loadConversationId(publicKey, id);
  }, [publicKey]);

  useEffect(() => {
    if (!parentOrigin) return;
    const b = createParentBridge(parentOrigin);
    bridge.current = b;
    const stop = b.listen((message) => {
      if (message.type === "opened") {
        hidden.current = false;
        unread.current = 0;
        inputRef.current?.focus();
      }
    });
    b.post({ type: "ready" });
    return () => {
      stop();
      bridge.current = null;
    };
  }, [parentOrigin]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, typing]);

  const trimmed = draft.trim();
  const canSend = !typing && trimmed.length > 0 && trimmed.length <= MAX_MESSAGE_LENGTH;
  const remaining = MAX_MESSAGE_LENGTH - draft.length;

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    const body = trimmed;
    const sentId = uuid();
    setDraft("");
    setMessages((m) => [...m, { id: sentId, role: "visitor", body }]);
    setTyping(true);
    const visitor = visitorId.current ?? getVisitorId();
    let reply: ChatMessage;
    try {
      const res = await getReply({
        key: publicKey,
        visitorId: visitor,
        conversationId: conversationId.current,
        message: body,
      });
      conversationId.current = res.conversationId;
      saveConversationId(publicKey, visitor, res.conversationId);
      reply = { id: uuid(), role: "bot", body: res.reply };
    } catch (error) {
      // The message wasn't answered: take it back out of the list and put the
      // text back in the input (unless the visitor already typed something new).
      setMessages((m) => m.filter((x) => x.id !== sentId));
      setDraft((current) => (current === "" ? body : current));
      const failure = error instanceof ChatError ? error.failure : null;
      reply = { id: uuid(), role: "bot", body: friendlyError(failure), error: true };
    }
    setTyping(false);
    setMessages((m) => [...m, reply]);
    if (hidden.current && bridge.current) {
      unread.current += 1;
      bridge.current.post({ type: "unread", count: unread.current });
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  function close() {
    hidden.current = true;
    bridge.current?.post({ type: "close" });
  }

  // Escape inside the iframe never reaches the host page, so the panel asks the loader to close.
  useEffect(() => {
    if (!parentOrigin) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      hidden.current = true;
      bridge.current?.post({ type: "close" });
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [parentOrigin]);

  return (
    <section
      aria-label={config.headerText}
      className="flex h-dvh min-w-[320px] flex-col overflow-hidden border border-border bg-glass-strong text-foreground backdrop-blur-glass-strong"
    >
      <header className="flex h-14 flex-none items-center justify-between gap-2 border-b border-border px-4">
        <h1 className="truncate text-sm font-semibold">{config.headerText}</h1>
        {parentOrigin ? (
          <button
            type="button"
            onClick={close}
            aria-label="Close chat"
            className="flex size-8 flex-none items-center justify-center rounded-control text-muted hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true">
              <path
                d="M5 5l10 10M15 5L5 15"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </button>
        ) : null}
      </header>

      <ol
        ref={listRef}
        aria-label="Messages"
        aria-live="polite"
        className="flex flex-1 flex-col gap-2 overflow-y-auto p-4 text-sm"
      >
        {messages.length === 0 ? (
          <li className="m-auto max-w-[16rem] text-center text-muted">
            Ask a question. We usually answer in seconds.
          </li>
        ) : null}
        {messages.map((m) => (
          <li
            key={m.id}
            data-role={m.role}
            className={cn(
              "max-w-[85%] rounded-panel px-3 py-2 break-words whitespace-pre-wrap",
              m.role === "visitor"
                ? "self-end rounded-br-sm bg-primary text-primary-foreground"
                : "self-start rounded-bl-sm bg-surface",
              m.error && "text-muted",
            )}
          >
            <span className="sr-only">{m.role === "visitor" ? "You: " : "Reply: "}</span>
            {m.body}
          </li>
        ))}
        {typing ? (
          <li
            role="status"
            className="flex items-center gap-1 self-start rounded-panel rounded-bl-sm bg-surface px-3 py-3"
          >
            <span className="sr-only">Typing…</span>
            {[0, 150, 300].map((delay) => (
              <span
                key={delay}
                aria-hidden="true"
                style={{ animationDelay: `${delay}ms` }}
                className="size-1.5 rounded-pill bg-muted motion-safe:animate-bounce"
              />
            ))}
          </li>
        ) : null}
      </ol>

      <form onSubmit={send} className="flex-none border-t border-border p-3">
        <div className="flex items-end gap-2">
          <label htmlFor="askwell-message" className="sr-only">
            Your message
          </label>
          <textarea
            ref={inputRef}
            id="askwell-message"
            rows={1}
            value={draft}
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Type your question…"
            aria-describedby={remaining <= COUNTER_THRESHOLD ? "askwell-counter" : undefined}
            className="max-h-32 min-h-10 flex-1 resize-none rounded-control border border-border bg-surface px-3 py-2 text-sm placeholder:text-muted focus-visible:outline-2 focus-visible:outline-ring"
          />
          <button
            type="submit"
            disabled={!canSend}
            className="h-10 flex-none rounded-control bg-primary px-4 text-sm font-medium text-primary-foreground enabled:hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-45"
          >
            Send
          </button>
        </div>
        {remaining <= COUNTER_THRESHOLD ? (
          <p
            id="askwell-counter"
            aria-live="polite"
            className={cn(
              "mt-1 text-right text-xs",
              remaining === 0 ? "text-foreground" : "text-muted",
            )}
          >
            {remaining} characters left
          </p>
        ) : null}
        {config.showBadge ? (
          <p className="mt-2 text-center text-[11px] text-muted">Powered by {APP_NAME}</p>
        ) : null}
      </form>
    </section>
  );
}
