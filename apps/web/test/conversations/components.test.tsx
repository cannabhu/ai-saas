import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ConversationSummary, GetConversationResponse } from "@askwell/shared";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const { ConversationList } = await import("../../components/conversations/conversation-list");
const { ConversationThread } = await import("../../components/conversations/conversation-thread");

const PROJECT_ID = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
const CONV = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-06T12:00:00Z");

const summaries: ConversationSummary[] = [
  {
    id: CONV,
    visitorId: "visitor_b",
    preview: "Do you ship <b>html</b> to Canada?",
    messageCount: 4,
    createdAt: "2026-12-06T11:55:00Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    visitorId: "visitor_a",
    preview: "Hours?",
    messageCount: 1,
    createdAt: "2026-12-05T12:00:00Z",
  },
];

const thread: GetConversationResponse = {
  conversation: {
    id: CONV,
    projectId: PROJECT_ID,
    visitorId: "visitor_b",
    createdAt: "2026-12-06T11:55:00Z",
  },
  messages: [
    {
      id: "m1",
      role: "visitor",
      body: "Hi <b>html</b>\nsecond line",
      createdAt: "2026-12-06T11:55:00Z",
    },
    { id: "m2", role: "bot", body: "<script>alert(1)</script>", createdAt: "2026-12-06T11:55:01Z" },
  ],
};

afterEach(() => {
  cleanup();
  refresh.mockClear();
});

describe("ConversationList", () => {
  it("lists conversations in the given order with preview, count, relative time and a link", () => {
    render(<ConversationList projectId={PROJECT_ID} conversations={summaries} now={NOW} />);
    const items = within(screen.getByRole("list", { name: "Conversations" })).getAllByRole("link");
    expect(items).toHaveLength(2);
    expect(items[0]?.getAttribute("href")).toBe(
      `/dashboard/projects/${PROJECT_ID}/conversations/${CONV}`,
    );
    expect(items[0]?.textContent).toContain("4 messages");
    expect(items[0]?.textContent).toContain("5 minutes ago");
    expect(items[1]?.textContent).toContain("1 message");
    expect(items[1]?.textContent).toContain("yesterday");
  });

  it("puts ph-no-capture on every preview", () => {
    render(<ConversationList projectId={PROJECT_ID} conversations={summaries} now={NOW} />);
    const previews = screen.getAllByTestId("conversation-preview");
    expect(previews).toHaveLength(2);
    for (const p of previews) expect(p.classList.contains("ph-no-capture")).toBe(true);
  });

  it("renders a preview containing HTML as literal text", () => {
    const { container } = render(
      <ConversationList projectId={PROJECT_ID} conversations={summaries} now={NOW} />,
    );
    expect(screen.getByText("Do you ship <b>html</b> to Canada?")).toBeTruthy();
    expect(container.querySelector("b")).toBeNull();
  });

  it("shows the empty state linking to Install", () => {
    render(<ConversationList projectId={PROJECT_ID} conversations={[]} now={NOW} />);
    expect(screen.getByRole("heading", { name: "No conversations yet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Install the widget" }).getAttribute("href")).toBe(
      `/dashboard/projects/${PROJECT_ID}/install`,
    );
  });

  it("refreshes the server data with router.refresh()", () => {
    render(<ConversationList projectId={PROJECT_ID} conversations={[]} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe("ConversationThread", () => {
  it("shows every message oldest first, visitor and bot told apart", () => {
    render(<ConversationThread {...thread} now={NOW} />);
    const items = within(screen.getByRole("list", { name: "Messages" })).getAllByRole("listitem");
    expect(items.map((li) => li.getAttribute("data-role"))).toEqual(["visitor", "bot"]);
    expect(items[0]?.textContent).toContain("Visitor");
    expect(items[1]?.textContent).toContain("Bot");
  });

  it("puts ph-no-capture on every message body", () => {
    render(<ConversationThread {...thread} now={NOW} />);
    const bodies = screen.getAllByTestId("message-body");
    expect(bodies).toHaveLength(2);
    for (const b of bodies) expect(b.classList.contains("ph-no-capture")).toBe(true);
  });

  it("renders message HTML as literal text", () => {
    const { container } = render(<ConversationThread {...thread} now={NOW} />);
    const bodies = screen.getAllByTestId("message-body");
    expect(bodies[0]?.textContent).toBe("Hi <b>html</b>\nsecond line");
    expect(bodies[1]?.textContent).toBe("<script>alert(1)</script>");
    expect(container.querySelector("b, script")).toBeNull();
  });

  it("links back to the list and has a Refresh button", () => {
    render(<ConversationThread {...thread} now={NOW} />);
    expect(screen.getByRole("link", { name: /All conversations/ }).getAttribute("href")).toBe(
      `/dashboard/projects/${PROJECT_ID}/conversations`,
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("handles a conversation with no messages", () => {
    render(<ConversationThread {...thread} messages={[]} now={NOW} />);
    expect(screen.getByText("This conversation has no messages.")).toBeTruthy();
  });
});

describe("conversation look", () => {
  it("marks each message with a decorative avatar and keeps bodies as text", () => {
    const html: GetConversationResponse = {
      ...thread,
      messages: [
        { id: "m1", role: "visitor", body: "<b>hi</b>", createdAt: "2026-12-06T11:00:00Z" },
        { id: "m2", role: "bot", body: "Hello", createdAt: "2026-12-06T11:00:01Z" },
      ],
    };
    const { container } = render(<ConversationThread {...html} now={NOW} />);
    const items = container.querySelectorAll("li[data-role]");
    expect(items).toHaveLength(2);
    for (const item of items) {
      const avatar = item.firstElementChild as HTMLElement;
      expect(avatar.getAttribute("aria-hidden")).toBe("true");
    }
    expect(items[0]?.querySelector("[data-testid='message-body']")?.textContent).toBe("<b>hi</b>");
    expect(container.querySelector("b")).toBeNull();
  });

  it("shows each conversation's message count and time in the list", () => {
    render(<ConversationList projectId={PROJECT_ID} conversations={summaries} now={NOW} />);
    const first = screen.getAllByRole("link")[0] as HTMLElement;
    expect(first.textContent).toMatch(/\d+ messages?/);
    expect(first.querySelector("time")).not.toBeNull();
  });
});
