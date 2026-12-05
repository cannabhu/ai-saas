import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { APP_NAME, DEFAULT_WIDGET_CONFIG, type WidgetConfig } from "@askwell/shared";

const ChatPanel = vi.fn((props: Record<string, unknown>) => (
  <div data-testid="panel" {...{ "data-origin": String(props.parentOrigin) }} />
));
vi.mock("../../components/embed/chat-panel", () => ({ ChatPanel }));

const getWidgetConfigByKey = vi.fn<(key: string) => Promise<WidgetConfig | null>>();
vi.mock("../../lib/widget/get-widget-config", () => ({ getWidgetConfigByKey }));

const { default: EmbedPage } = await import("../../app/embed/page");

const PRO_CONFIG: WidgetConfig = {
  ...DEFAULT_WIDGET_CONFIG,
  buttonColor: "#2563eb",
  headerText: "Ask Acme",
  showBadge: false,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function renderPage(params: Record<string, string>) {
  render(await EmbedPage({ params: Promise.resolve({}), searchParams: Promise.resolve(params) }));
}

describe("/embed page", () => {
  it("passes the key, the validated origin and the project's plan-applied config", async () => {
    getWidgetConfigByKey.mockResolvedValue(PRO_CONFIG);
    await renderPage({ key: "pk_test12345678", origin: "https://shop.example/some/page" });
    expect(getWidgetConfigByKey).toHaveBeenCalledWith("pk_test12345678");
    expect(ChatPanel.mock.calls[0]?.[0]).toMatchObject({
      publicKey: "pk_test12345678",
      parentOrigin: "https://shop.example",
      config: PRO_CONFIG,
    });
  });

  it("drops an invalid origin (no postMessage) but still shows the panel", async () => {
    getWidgetConfigByKey.mockResolvedValue(PRO_CONFIG);
    await renderPage({ key: "pk_test12345678", origin: "*" });
    expect(ChatPanel.mock.calls[0]?.[0]).toMatchObject({ parentOrigin: null });
  });

  it.each([
    ["an invalid key", { key: "nope" }, null],
    ["an unknown key", { key: "pk_unknown1234" }, null],
  ])("%s shows the unavailable state", async (_name, params, config) => {
    getWidgetConfigByKey.mockResolvedValue(config);
    await renderPage(params);
    expect(ChatPanel).not.toHaveBeenCalled();
    expect(screen.getByText(/isn.t available/)).toBeTruthy();
    expect(document.body.textContent).not.toContain(APP_NAME);
  });

  it("an invalid key never reaches the database", async () => {
    await renderPage({ key: "nope" });
    expect(getWidgetConfigByKey).not.toHaveBeenCalled();
  });

  it("a failed config read shows the unavailable state, not a crash", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getWidgetConfigByKey.mockRejectedValue(new Error("db down"));
    await renderPage({ key: "pk_test12345678" });
    expect(ChatPanel).not.toHaveBeenCalled();
    expect(screen.getByText(/isn.t available/)).toBeTruthy();
  });
});
