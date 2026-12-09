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

const {
  ChatPanel,
  COUNTER_THRESHOLD,
  FRIENDLY_ERRORS,
  getReply: realGetReply,
} = await import("../../components/embed");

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

function renderPanelBase(props: Partial<Parameters<typeof ChatPanel>[0]> = {}) {
  return render(
    <ChatPanel
      publicKey={KEY}
      parentOrigin={HOST}
      config={{ ...DEFAULT_WIDGET_CONFIG, showBadge: true }}
      {...props}
    />,
  );
}

const renderPanel = renderPanelBase;
const input = () => screen.getByLabelText("Your message") as HTMLTextAreaElement;
const sendButton = () => screen.getByRole("button", { name: "Send" }) as HTMLButtonElement;
const messages = () => within(screen.getByRole("list", { name: "Messages" }));

function type(text: string) {
  fireEvent.change(input(), { target: { value: text } });
}

describe("ChatPanel: sending", () => {
  it("send → visitor message → typing (Send disabled) → reply from POST /api/widget/chat", async () => {
    let answer: (r: Response) => void = () => {};
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    vi.stubGlobal("fetch", fetchMock);
    renderPanel();
    type("  Do you ship to Canada?  ");
    fireEvent.click(sendButton());

    expect(messages().getByText("Do you ship to Canada?")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Typing");
    expect(input().value).toBe("");
    type("next one");
    expect(sendButton().disabled).toBe(true);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/widget/chat");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toMatchObject({
      key: KEY,
      message: "Do you ship to Canada?",
    });

    await act(async () =>
      answer(
        Response.json({
          conversationId: "0b1f7f3e-1a2b-4c3d-8e9f-0a1b2c3d4e5f",
          reply: "Yes, we do.",
        }),
      ),
    );
    expect(screen.queryByRole("status")).toBeNull();
    expect(messages().getByText("Yes, we do.")).toBeTruthy();
    vi.unstubAllGlobals();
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
    expect(messages().getByText(FRIENDLY_ERRORS.failed)).toBeTruthy();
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

describe("ChatPanel: errors and the conversation", () => {
  const CONV = "0b1f7f3e-1a2b-4c3d-8e9f-0a1b2c3d4e5f";

  function stubFetch(...responses: Array<Response | Error>) {
    const fetchMock = vi.fn(async () => {
      const next = responses.shift();
      if (!next) throw new Error("no more responses");
      if (next instanceof Error) throw next;
      return next;
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }
  const apiErr = (code: string, status: number) =>
    Response.json({ error: { code, message: "x" } }, { status });
  const bodyOf = (m: ReturnType<typeof stubFetch>, i: number) =>
    JSON.parse(String((m.mock.calls[i] as unknown as [string, RequestInit])[1].body)) as Record<
      string,
      unknown
    >;

  afterEach(() => vi.unstubAllGlobals());

  // The real client (real fetch path), minus the resend delay.
  const getReply: typeof realGetReply = (i) => realGetReply(i, { resendDelayMs: 0 });
  const renderPanel = (props: Partial<Parameters<typeof ChatPanel>[0]> = {}) =>
    renderPanelBase({ getReply, ...props });
  const retryLink = () => messages().queryByRole("button", { name: "Retry" });
  const sendOk = (reply: string) => Response.json({ conversationId: CONV, reply });
  const offline = () => new TypeError("Failed to fetch");

  it.each([
    ["rate_limited", 429, FRIENDLY_ERRORS.rate_limited],
    ["quota_exceeded", 429, FRIENDLY_ERRORS.quota_exceeded],
    ["message_blocked", 422, FRIENDLY_ERRORS.message_blocked],
  ])(
    "%s shows its notice, no Retry, no resend, and keeps the typed text",
    async (code, status, notice) => {
      const fetchMock = stubFetch(apiErr(code, status));
      renderPanel();
      type("my question");
      await act(async () => fireEvent.click(sendButton()));
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(messages().getByText(notice)).toBeTruthy();
      expect(retryLink()).toBeNull();
      expect(messages().queryByText("my question")).toBeNull();
      expect(input().value).toBe("my question");
      expect(sendButton().disabled).toBe(false);
    },
  );

  it("each message gets its own clientMessageId", async () => {
    const fetchMock = stubFetch(sendOk("one"), sendOk("two"));
    renderPanel();
    type("a");
    await act(async () => fireEvent.click(sendButton()));
    type("b");
    await act(async () => fireEvent.click(sendButton()));
    const [a, b] = [bodyOf(fetchMock, 0), bodyOf(fetchMock, 1)];
    expect(a.clientMessageId).toMatch(/^[0-9a-f-]{36}$/);
    expect(b.clientMessageId).toMatch(/^[0-9a-f-]{36}$/);
    expect(a.clientMessageId).not.toBe(b.clientMessageId);
  });

  it("a network blip is resent once automatically with the same id, and the reply shows", async () => {
    const fetchMock = stubFetch(offline(), sendOk("got it"));
    renderPanel();
    type("hello?");
    await act(async () => fireEvent.click(sendButton()));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodyOf(fetchMock, 1).clientMessageId).toBe(bodyOf(fetchMock, 0).clientMessageId);
    expect(messages().getByText("got it")).toBeTruthy();
    expect(messages().queryByText(FRIENDLY_ERRORS.failed)).toBeNull();
  });

  it.each([
    ["offline twice", [offline(), offline()]],
    ["a 500 twice", [apiErr("internal", 500), apiErr("internal", 500)]],
  ])("%s → the generic notice with Retry; the message stays", async (_name, failures) => {
    stubFetch(...failures);
    renderPanel();
    type("hello?");
    await act(async () => fireEvent.click(sendButton()));
    expect(messages().getByText(FRIENDLY_ERRORS.failed)).toBeTruthy();
    expect(retryLink()).toBeTruthy();
    // Retry is the only way to resend it, so the text isn't put back in the input.
    expect(messages().getByText("hello?")).toBeTruthy();
    expect(input().value).toBe("");
  });

  it("Retry resends with the same clientMessageId and the reply replaces the error", async () => {
    const fetchMock = stubFetch(offline(), offline(), sendOk("here you go"));
    renderPanel();
    type("hello?");
    await act(async () => fireEvent.click(sendButton()));
    const sentId = bodyOf(fetchMock, 0).clientMessageId;

    await act(async () => fireEvent.click(messages().getByRole("button", { name: "Retry" })));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(bodyOf(fetchMock, 2)).toMatchObject({ message: "hello?", clientMessageId: sentId });
    expect(messages().getByText("here you go")).toBeTruthy();
    expect(messages().queryByText(FRIENDLY_ERRORS.failed)).toBeNull();
    expect(retryLink()).toBeNull();
    const items = messages()
      .getAllByRole("listitem")
      .map((li) => li.getAttribute("data-role"));
    expect(items).toEqual(["visitor", "bot"]);
  });

  it("Retry's reply takes the error's place, before messages sent since", async () => {
    stubFetch(offline(), offline(), sendOk("second answer"), sendOk("first answer"));
    renderPanel();
    type("first");
    await act(async () => fireEvent.click(sendButton()));
    type("second");
    await act(async () => fireEvent.click(sendButton()));
    await act(async () => fireEvent.click(messages().getByRole("button", { name: "Retry" })));
    const texts = messages()
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(texts).toEqual([
      "You: first",
      "Reply: first answer",
      "You: second",
      "Reply: second answer",
    ]);
  });

  it("Retry that hits a quota error shows that notice, without another Retry", async () => {
    stubFetch(offline(), offline(), apiErr("quota_exceeded", 429));
    renderPanel();
    type("hello?");
    await act(async () => fireEvent.click(sendButton()));
    await act(async () => fireEvent.click(messages().getByRole("button", { name: "Retry" })));
    expect(messages().getByText(FRIENDLY_ERRORS.quota_exceeded)).toBeTruthy();
    expect(retryLink()).toBeNull();
  });

  it("Retry is disabled while a reply is on its way", async () => {
    let release: (r: Response) => void = () => {};
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(offline())
      .mockRejectedValueOnce(offline())
      .mockImplementationOnce(() => new Promise<Response>((r) => (release = r)));
    vi.stubGlobal("fetch", fetchMock);
    renderPanel();
    type("a");
    await act(async () => fireEvent.click(sendButton()));
    type("b");
    await act(async () => fireEvent.click(sendButton()));
    expect((retryLink() as HTMLButtonElement).disabled).toBe(true);
    await act(async () => release(sendOk("b answer")));
    expect((retryLink() as HTMLButtonElement).disabled).toBe(false);
  });

  it("keeps the conversationId across messages and reloads", async () => {
    const fetchMock = stubFetch(
      Response.json({ conversationId: CONV, reply: "one" }),
      Response.json({ conversationId: CONV, reply: "two" }),
      Response.json({ conversationId: CONV, reply: "three" }),
    );
    renderPanel();
    type("a");
    await act(async () => fireEvent.click(sendButton()));
    type("b");
    await act(async () => fireEvent.click(sendButton()));
    expect(bodyOf(fetchMock, 0).conversationId).toBeUndefined();
    expect(bodyOf(fetchMock, 1).conversationId).toBe(CONV);

    cleanup(); // "reload"
    renderPanel();
    type("c");
    await act(async () => fireEvent.click(sendButton()));
    expect(bodyOf(fetchMock, 2)).toMatchObject({
      conversationId: CONV,
      visitorId: bodyOf(fetchMock, 0).visitorId,
    });
  });

  it("a stale conversation (404) is dropped and the message retried once without it", async () => {
    const NEW = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
    const fetchMock = stubFetch(
      Response.json({ conversationId: CONV, reply: "first" }),
      apiErr("not_found", 404),
      Response.json({ conversationId: NEW, reply: "fresh start" }),
      Response.json({ conversationId: NEW, reply: "again" }),
    );
    renderPanel();
    type("a");
    await act(async () => fireEvent.click(sendButton()));
    type("b");
    await act(async () => fireEvent.click(sendButton()));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(bodyOf(fetchMock, 1).conversationId).toBe(CONV);
    expect(bodyOf(fetchMock, 2).conversationId).toBeUndefined();
    expect(messages().getByText("fresh start")).toBeTruthy();

    type("c");
    await act(async () => fireEvent.click(sendButton()));
    expect(bodyOf(fetchMock, 3).conversationId).toBe(NEW);
  });

  it("only one retry: a second 404 shows the generic notice", async () => {
    const fetchMock = stubFetch(
      Response.json({ conversationId: CONV, reply: "first" }),
      apiErr("not_found", 404),
      apiErr("not_found", 404),
    );
    renderPanel();
    type("a");
    await act(async () => fireEvent.click(sendButton()));
    type("b");
    await act(async () => fireEvent.click(sendButton()));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(messages().getByText(FRIENDLY_ERRORS.failed)).toBeTruthy();
  });

  it("renders a reply containing HTML as text", async () => {
    stubFetch(Response.json({ conversationId: CONV, reply: "<img src=x onerror=alert(1)>" }));
    renderPanel();
    type("hi");
    await act(async () => fireEvent.click(sendButton()));
    expect(screen.getByRole("list", { name: "Messages" }).querySelector("img")).toBeNull();
    expect(messages().getByText("<img src=x onerror=alert(1)>")).toBeTruthy();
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
