import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { APP_NAME } from "@askwell/shared";

const ChatPanel = vi.fn((props: Record<string, unknown>) => (
  <div data-testid="panel" {...{ "data-origin": String(props.parentOrigin) }} />
));
vi.mock("../../components/embed/chat-panel", () => ({ ChatPanel }));

const { default: EmbedPage } = await import("../../app/embed/page");

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function renderPage(params: Record<string, string>) {
  render(await EmbedPage({ params: Promise.resolve({}), searchParams: Promise.resolve(params) }));
}

describe("/embed page", () => {
  it("passes the key, the validated origin and the default config with the badge", async () => {
    await renderPage({ key: "pk_test12345678", origin: "https://shop.example/some/page" });
    const props = ChatPanel.mock.calls[0]?.[0];
    expect(props).toMatchObject({
      publicKey: "pk_test12345678",
      parentOrigin: "https://shop.example",
      config: { showBadge: true },
    });
  });

  it("drops an invalid origin (no postMessage) but still shows the panel", async () => {
    await renderPage({ key: "pk_test12345678", origin: "*" });
    expect(ChatPanel.mock.calls[0]?.[0]).toMatchObject({ parentOrigin: null });
  });

  it("shows a short message instead of the panel for a missing or invalid key", async () => {
    await renderPage({ key: "nope" });
    expect(ChatPanel).not.toHaveBeenCalled();
    expect(screen.getByText(/isn.t available/)).toBeTruthy();
    expect(document.body.textContent).not.toContain(APP_NAME);
  });
});
