import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const listConversations = vi.hoisted(() => vi.fn());
const getConversation = vi.hoisted(() => vi.fn());
const notFound = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound,
  unstable_rethrow: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
  useParams: () => ({ id: PROJECT_ID }),
}));
vi.mock("../../lib/conversations", () => ({ listConversations, getConversation }));

const PROJECT_ID = "3f1c2b6e-8a4d-4c1e-9b7a-2d5e6f708192";
const OTHER_PROJECT = "b7d1f0aa-2c3e-4f50-8a61-7b8c9d0e1f23";
const CONV = "11111111-1111-4111-8111-111111111111";

const { default: ConversationsPage } =
  await import("../../app/dashboard/projects/[id]/conversations/page");
const { default: ConversationPage } =
  await import("../../app/dashboard/projects/[id]/conversations/[conversationId]/page");
const { default: ConversationNotFound } =
  await import("../../app/dashboard/projects/[id]/conversations/[conversationId]/not-found");
const { default: ConversationsLoading } =
  await import("../../app/dashboard/projects/[id]/conversations/loading");

const THREAD = {
  conversation: {
    id: CONV,
    projectId: PROJECT_ID,
    visitorId: "v_1",
    createdAt: "2026-12-06T10:00:00Z",
  },
  messages: [{ id: "m1", role: "visitor", body: "Hello", createdAt: "2026-12-06T10:00:00Z" }],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(cleanup);

const listPage = (id = PROJECT_ID) => ConversationsPage({ params: Promise.resolve({ id }) });
const threadPage = (id = PROJECT_ID, conversationId = CONV) =>
  ConversationPage({ params: Promise.resolve({ id, conversationId }) });

describe("conversations list page", () => {
  it("lists the project's conversations", async () => {
    listConversations.mockResolvedValue([
      {
        id: CONV,
        visitorId: "v_1",
        preview: "Hello there",
        messageCount: 2,
        createdAt: "2026-12-06T10:00:00Z",
      },
    ]);
    render(await listPage());
    expect(listConversations).toHaveBeenCalledWith(PROJECT_ID);
    expect(screen.getByText("Hello there")).toBeTruthy();
  });

  it("404s when the project isn't the owner's", async () => {
    listConversations.mockResolvedValue(null);
    await expect(listPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("404s on a malformed project id without reading", async () => {
    await expect(listPage("nope")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(listConversations).not.toHaveBeenCalled();
  });

  it("shows an error state without details when loading fails", async () => {
    listConversations.mockRejectedValue(new Error("secret db detail"));
    render(await listPage());
    expect(screen.getByText("We couldn't load your conversations")).toBeTruthy();
    expect(screen.queryByText(/secret db detail/)).toBeNull();
  });

  it("has a loading state", () => {
    render(<ConversationsLoading />);
    expect(screen.getByRole("status").textContent).toContain("Loading conversations");
  });
});

describe("conversation thread page", () => {
  it("shows the thread", async () => {
    getConversation.mockResolvedValue(THREAD);
    render(await threadPage());
    expect(getConversation).toHaveBeenCalledWith(CONV);
    expect(screen.getByTestId("message-body").textContent).toBe("Hello");
  });

  it("404s for another owner's (or a missing) conversation", async () => {
    getConversation.mockResolvedValue(null);
    await expect(threadPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("404s when the conversation is in another project than the URL's", async () => {
    getConversation.mockResolvedValue(THREAD);
    await expect(threadPage(OTHER_PROJECT)).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("404s on a malformed conversation id without reading", async () => {
    await expect(threadPage(PROJECT_ID, "123")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(getConversation).not.toHaveBeenCalled();
  });

  it("shows an error state when loading fails", async () => {
    getConversation.mockRejectedValue(new Error("boom"));
    render(await threadPage());
    expect(screen.getByText("We couldn't load this conversation")).toBeTruthy();
  });

  it("not-found links back to the project's conversations", () => {
    render(<ConversationNotFound />);
    expect(screen.getByRole("link", { name: "Back to conversations" }).getAttribute("href")).toBe(
      `/dashboard/projects/${PROJECT_ID}/conversations`,
    );
  });
});
