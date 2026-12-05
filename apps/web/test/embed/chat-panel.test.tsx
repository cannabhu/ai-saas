import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import {
  APP_NAME,
  DEFAULT_WIDGET_CONFIG,
  MAX_MESSAGE_LENGTH,
  type LoaderMessage,
  type WidgetChatInput,
  type WidgetChatResponse,
} from "@askwell/shared";

// The bridge is unit-tested on its own; here it's replaced to see what the panel posts.
const posts: unknown[] = [];
let deliver: ((m: LoaderMessage) => void) | null = null;
const createParentBridge = vi.fn((origin: string) => ({
  origin,
  post: (m: unknown) => posts.push(m),
  listen: (fn: (m: LoaderMessage) => void) => {
    deliver = fn;
    return () => {
      deliver = null;
    };
  },
}));
vi.mock("../../components/embed/parent-bridge", () => ({ createParentBridge }));

const { ChatPanel, COUNTER_THRESHOLD, ERROR_REPLY, MOCK_REPLY, MOCK_TYPING_MS } =
  await import("../../components/embed");

const KEY = "pk_test12345678";
const HOST = "https://shop.example";

beforeEach(() => {
  posts.length = 0;
  deliver = null;
  vi.clearAllMocks();
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function renderPanel(props: Partial<Parameters<typeof ChatPanel>[0]> = {}) {
  return render(
    <ChatPanel
      publicKey={KEY}
      parentOrigin={HOST}
      config={{ ...DEFAULT_WIDGET_CONFIG, showBadge: true }}
      {...props}
    />,
  );
}

const input = () => screen.getByLabelText("Your message") as HTMLTextAreaElement;
const sendButton = () => screen.getByRole("button", { name: "Send" }) as HTMLButtonElement;
const messages = () => within(screen.getByRole("list", { name: "Messages" }));

function type(text: string) {
  fireEvent.change(input(), { target: { value: text } });
}

describe("ChatPanel: sending", () => {
  it("send → visitor message → typing → mock reply", async () => {
    vi.useFakeTimers();
    renderPanel();
    type("  Do you ship to Canada?  ");
    fireEvent.click(sendButton());

    expect(messages().getByText("Do you ship to Canada?")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Typing");
    expect(input().value).toBe("");
    expect(sendButton().disabled).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MOCK_TYPING_MS);
    });
    expect(screen.queryByRole("status")).toBeNull();
    expect(messages().getByText(MOCK_REPLY)).toBeTruthy();
  });

  it("sends the key, visitor ID and conversation ID to getReply, and keeps the conversation", async () => {
    const getReply = vi.fn<(input: WidgetChatInput) => Promise<WidgetChatResponse>>(async () => ({
      conversationId: "0b1f7f3e-1a2b-4c3d-8e9f-0a1b2c3d4e5f",
      reply: "ok",
    }));
    renderPanel({ getReply });
    type("one");
    await act(async () => fireEvent.click(sendButton()));
    type("two");
    await act(async () => fireEvent.click(sendButton()));

    const [first, second] = getReply.mock.calls.map(([arg]) => arg);
    expect(first).toMatchObject({ key: KEY, message: "one", conversationId: undefined });
    expect(first?.visitorId).toMatch(/^[A-Za-z0-9_-]{8,100}$/);
    expect(second).toMatchObject({
      message: "two",
      visitorId: first?.visitorId,
      conversationId: "0b1f7f3e-1a2b-4c3d-8e9f-0a1b2c3d4e5f",
    });
  });

  it("Enter sends; Shift+Enter doesn't", async () => {
    const getReply = vi.fn(async () => ({ conversationId: "c", reply: "ok" }));
    renderPanel({ getReply });
    type("hello");
    fireEvent.keyDown(input(), { key: "Enter", shiftKey: true });
    expect(getReply).not.toHaveBeenCalled();
    await act(async () => fireEvent.keyDown(input(), { key: "Enter" }));
    expect(getReply).toHaveBeenCalledTimes(1);
  });

  it("shows a friendly error if the reply fails", async () => {
    renderPanel({ getReply: vi.fn().mockRejectedValue(new Error("down")) });
    type("hi");
    await act(async () => fireEvent.click(sendButton()));
    expect(messages().getByText(ERROR_REPLY)).toBeTruthy();
  });

  it("renders messages as text, never HTML", async () => {
    const html = '<img src=x onerror="alert(1)"><b>bold</b>';
    renderPanel({ getReply: vi.fn(async () => ({ conversationId: "c", reply: html })) });
    type(html);
    await act(async () => fireEvent.click(sendButton()));
    const list = screen.getByRole("list", { name: "Messages" });
    expect(list.querySelector("img")).toBeNull();
    expect(list.querySelector("b")).toBeNull();
    expect(messages().getAllByText(html)).toHaveLength(2);
  });
});

describe("ChatPanel: length limit", () => {
  it("caps input at MAX_MESSAGE_LENGTH and shows a counter near the limit", () => {
    renderPanel();
    expect(input().maxLength).toBe(MAX_MESSAGE_LENGTH);

    type("a".repeat(MAX_MESSAGE_LENGTH - COUNTER_THRESHOLD - 1));
    expect(screen.queryByText(/characters left/)).toBeNull();

    type("a".repeat(MAX_MESSAGE_LENGTH - COUNTER_THRESHOLD));
    expect(screen.getByText(`${COUNTER_THRESHOLD} characters left`)).toBeTruthy();

    type("a".repeat(MAX_MESSAGE_LENGTH));
    expect(screen.getByText("0 characters left")).toBeTruthy();
    expect(sendButton().disabled).toBe(false);
  });

  it("won't send an empty or blank message", () => {
    renderPanel();
    expect(sendButton().disabled).toBe(true);
    type("   \n ");
    expect(sendButton().disabled).toBe(true);
  });
});

describe("ChatPanel: config", () => {
  it("shows the header text, and the badge only when the config says so", () => {
    renderPanel({ config: { ...DEFAULT_WIDGET_CONFIG, headerText: "Hi there", showBadge: true } });
    expect(screen.getByRole("heading", { name: "Hi there" })).toBeTruthy();
    expect(screen.getByText(`Powered by ${APP_NAME}`)).toBeTruthy();
    cleanup();

    renderPanel({ config: { ...DEFAULT_WIDGET_CONFIG, showBadge: false } });
    expect(screen.queryByText(`Powered by ${APP_NAME}`)).toBeNull();
  });
});

describe("ChatPanel: parent messages", () => {
  it("posts ready on load, to a bridge for the given origin", () => {
    renderPanel();
    expect(createParentBridge).toHaveBeenCalledWith(HOST);
    expect(posts).toEqual([{ type: "ready" }]);
  });

  it("close button posts close; replies while hidden post unread; opened resets it", async () => {
    const getReply = vi.fn(async () => ({ conversationId: "c", reply: "ok" }));
    renderPanel({ getReply });

    // A reply while visible: no unread.
    type("a");
    await act(async () => fireEvent.click(sendButton()));
    expect(posts).toEqual([{ type: "ready" }]);

    fireEvent.click(screen.getByRole("button", { name: "Close chat" }));
    expect(posts.at(-1)).toEqual({ type: "close" });

    type("b");
    await act(async () => fireEvent.click(sendButton()));
    type("c");
    await act(async () => fireEvent.click(sendButton()));
    expect(posts.slice(-2)).toEqual([
      { type: "unread", count: 1 },
      { type: "unread", count: 2 },
    ]);

    act(() => deliver?.({ source: "askwell", type: "opened" }));
    type("d");
    await act(async () => fireEvent.click(sendButton()));
    expect(posts.at(-1)).toEqual({ type: "unread", count: 2 }); // nothing new while visible
  });

  it("Escape posts close; opened focuses the input", () => {
    renderPanel();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(posts.at(-1)).toEqual({ type: "close" });

    act(() => deliver?.({ source: "askwell", type: "opened" }));
    expect(document.activeElement).toBe(input());
  });

  it("without a valid parent origin: no bridge, no close button, chat still works", async () => {
    renderPanel({
      parentOrigin: null,
      getReply: vi.fn(async () => ({ conversationId: "c", reply: "ok" })),
    });
    expect(createParentBridge).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Close chat" })).toBeNull();
    type("hi");
    await act(async () => fireEvent.click(sendButton()));
    expect(messages().getByText("ok")).toBeTruthy();
  });

  it("doesn't crash when localStorage throws", async () => {
    const spy = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    const getReply = vi.fn<(input: WidgetChatInput) => Promise<WidgetChatResponse>>(async () => ({
      conversationId: "c",
      reply: "ok",
    }));
    renderPanel({ getReply });
    type("hi");
    await act(async () => fireEvent.click(sendButton()));
    expect(getReply.mock.calls[0]?.[0].visitorId).toMatch(/^[A-Za-z0-9_-]{8,100}$/);
    spy.mockRestore();
  });
});
