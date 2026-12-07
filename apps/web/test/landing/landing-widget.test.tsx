import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLAN_LIMITS } from "@askwell/shared";

vi.mock("server-only", () => ({}));
const { landingWidgetKey } = await import("../../lib/landing/widget-key");
const { LandingWidget, LiveDemo, SAMPLE_QUESTIONS, WIDGET_HOST_SELECTOR } =
  await import("../../components/landing");

const KEY = "pk_0123456789abcdef";
const widgetScripts = () => document.querySelectorAll('script[src="/widget.js"]');
function addHost() {
  const host = document.createElement("div");
  host.setAttribute("data-askwell-widget", "");
  document.body.appendChild(host);
}

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("landingWidgetKey (server only)", () => {
  it("returns a well-formed public key, trimmed", () => {
    expect(landingWidgetKey({ LANDING_WIDGET_KEY: ` ${KEY} ` })).toBe(KEY);
  });

  it("returns null when unset, empty or not a public key", () => {
    for (const value of [undefined, "", "  ", "sk_secret", 'pk_x" onload="alert(1)', "pk_"]) {
      expect(landingWidgetKey({ LANDING_WIDGET_KEY: value })).toBeNull();
    }
  });

  it("is a server variable, never NEXT_PUBLIC_", () => {
    expect(landingWidgetKey({ NEXT_PUBLIC_LANDING_WIDGET_KEY: KEY })).toBeNull();
    const source = readFileSync(resolve(__dirname, "../../lib/landing/widget-key.ts"), "utf8");
    expect(source).toContain('import "server-only"');
    expect(source).toContain("env.LANDING_WIDGET_KEY");
    expect(source).not.toMatch(/env\.NEXT_PUBLIC_/);
  });
});

describe("LandingWidget", () => {
  it("adds the same-origin loader with the key, once", () => {
    render(<LandingWidget widgetKey={KEY} />);
    const scripts = widgetScripts();
    expect(scripts).toHaveLength(1);
    const script = scripts[0] as HTMLScriptElement;
    expect(script.getAttribute("src")).toBe("/widget.js");
    expect(script.dataset.key).toBe(KEY);
    expect(script.defer).toBe(true);
  });

  it("removes the loader and the widget when the landing unmounts", async () => {
    const { unmount } = render(<LandingWidget widgetKey={KEY} />);
    addHost();
    unmount();
    expect(widgetScripts()).toHaveLength(0);
    expect(document.querySelector(WIDGET_HOST_SELECTOR)).toBeNull();
  });

  it("also removes a widget that finishes loading after the visitor left", async () => {
    const { unmount } = render(<LandingWidget widgetKey={KEY} />);
    unmount();
    addHost(); // the config fetch resolved late
    await act(async () => {}); // let the MutationObserver run
    expect(document.querySelector(WIDGET_HOST_SELECTOR)).toBeNull();
  });

  it("keeps a single widget while mounted", async () => {
    render(<LandingWidget widgetKey={KEY} />);
    addHost();
    addHost();
    await act(async () => {});
    expect(document.querySelectorAll(WIDGET_HOST_SELECTOR)).toHaveLength(1);
  });
});

describe("LiveDemo", () => {
  it("without the widget: today's static preview only", () => {
    render(<LiveDemo />);
    expect(screen.getByTestId("widget-mock")).toBeTruthy();
    expect(screen.queryByTestId("try-the-widget")).toBeNull();
  });

  it("with the widget: points to the real button, with sample questions and a short preview", () => {
    render(<LiveDemo live />);
    const tryIt = screen.getByTestId("try-the-widget");
    expect(
      screen.getByRole("heading", { level: 3, name: "Try it: the chat button in the corner" }),
    ).toBeTruthy();
    for (const question of SAMPLE_QUESTIONS) expect(tryIt.textContent).toContain(question);
    // The preview drops its own chat button: the real one is in the corner.
    expect(screen.getByTestId("widget-mock").textContent).not.toContain("Chat with us");
  });

  it("without the widget, the preview keeps its button", () => {
    render(<LiveDemo />);
    expect(screen.getByTestId("widget-mock").textContent).toContain("Chat with us");
  });
});

describe("docs/landing-knowledge.md", () => {
  const doc = readFileSync(resolve(__dirname, "../../../../docs/landing-knowledge.md"), "utf8");
  const project = readFileSync(resolve(__dirname, "../../../../docs/project.md"), "utf8");

  it("states Pro's price from project.md §5", () => {
    expect(project).toMatch(/\| Price\s+\| \$0\s+\| \$25\/month\s+\|/);
    expect(doc).toContain("Pro costs $25/month");
    expect(doc).toContain("Free costs $0");
  });

  it("matches the plan limits in packages/shared", () => {
    const n = (value: number) => value.toLocaleString("en-US");
    for (const [plan, limits] of Object.entries(PLAN_LIMITS)) {
      expect(doc, plan).toContain(`${n(limits.messagesPerMonth)} messages per month per project`);
      expect(doc, plan).toContain(`${n(limits.knowledgeSources)} knowledge sources per project`);
    }
    expect(doc).toContain(`${PLAN_LIMITS.free.projects} project\n`);
    expect(doc).toContain(`${PLAN_LIMITS.pro.projects} projects\n`);
  });
});
