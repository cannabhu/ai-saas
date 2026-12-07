import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WIDGET_CONFIG, type WidgetConfig } from "@askwell/shared";
import { FONT_STACK, renderButton } from "./button";
import { attachPanel, type PanelController } from "./panel";

const APP = "https://app.example.test";
const KEY = "pk_test12345678";

let controllers: PanelController[] = [];

function setup(over: Partial<WidgetConfig> = {}, reducedMotion = false) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((q: string) => ({ matches: reducedMotion && q.includes("reduce"), media: q })),
  );
  const config = { ...DEFAULT_WIDGET_CONFIG, ...over };
  const rendered = renderButton(config);
  const panel = attachPanel(rendered, { config, appOrigin: APP, key: KEY });
  controllers.push(panel);
  const panelEl = rendered.root.querySelector<HTMLElement>(".panel");
  if (!panelEl) throw new Error("no panel");
  return { ...rendered, panel, panelEl };
}

/** Delivers a message to the loader as if from `source` at `origin`. */
function deliver(data: unknown, origin: string, source: MessageEventSource | null) {
  window.dispatchEvent(new MessageEvent("message", { data, origin, source }));
}

/** The iframe's window, with postMessage spied, after the panel says "ready". */
function readyFrame(panel: PanelController) {
  const frameWin = panel.iframe?.contentWindow;
  if (!frameWin) throw new Error("no iframe window");
  const postMessage = vi.spyOn(frameWin, "postMessage").mockImplementation(() => {});
  deliver({ source: "askwell", type: "ready" }, APP, frameWin);
  return { frameWin, postMessage };
}

beforeEach(() => {
  document.body.innerHTML = "";
});
afterEach(() => {
  for (const c of controllers) c.destroy();
  controllers = [];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("open and close", () => {
  it("no iframe until the first click; clicks toggle it", () => {
    const { button, panel, panelEl, root } = setup();
    expect(root.querySelector("iframe")).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");

    button.click();
    expect(panel.isOpen).toBe(true);
    expect(panelEl.dataset.open).toBe("true");
    expect(button.getAttribute("aria-expanded")).toBe("true");

    button.click();
    expect(panel.isOpen).toBe(false);
    expect(panelEl.dataset.open).toBe("false");
    expect(root.querySelectorAll("iframe")).toHaveLength(1); // kept, so the chat survives
  });

  it("points the iframe at /embed with the key and the host page origin", () => {
    const { button, panel } = setup();
    button.click();
    const src = new URL(panel.iframe?.src ?? "");
    expect(src.origin).toBe(APP);
    expect(src.pathname).toBe("/embed");
    expect(src.searchParams.get("key")).toBe(KEY);
    expect(src.searchParams.get("origin")).toBe(window.location.origin);
    expect(document.body.children).toHaveLength(1); // still one host element
  });

  it("sends opened to the app origin (never *) once the panel is ready, and on every open", () => {
    const { button, panel } = setup();
    button.click();
    const { postMessage } = readyFrame(panel);
    expect(postMessage).toHaveBeenLastCalledWith({ source: "askwell", type: "opened" }, APP);

    button.click();
    button.click();
    expect(postMessage).toHaveBeenCalledTimes(2);
    for (const call of postMessage.mock.calls) expect(call[1]).toBe(APP);
  });

  it("a close message hides the panel and returns focus to the button", () => {
    const { button, panel } = setup();
    button.click();
    const { frameWin } = readyFrame(panel);
    deliver({ source: "askwell", type: "close" }, APP, frameWin);
    expect(panel.isOpen).toBe(false);
    expect(button.getRootNode() instanceof ShadowRoot).toBe(true);
    expect((button.getRootNode() as ShadowRoot).activeElement).toBe(button);
  });

  it("Escape on the host page closes the panel and returns focus to the button", () => {
    const { button, panel } = setup();
    button.click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(panel.isOpen).toBe(false);
    expect((button.getRootNode() as ShadowRoot).activeElement).toBe(button);
  });
});

describe("unread badge font", () => {
  it("sets the widget font stack on the badge itself, not system-ui", () => {
    const { root } = setup();
    const badge = root.querySelector<HTMLElement>(".badge");
    if (!badge) throw new Error("no badge");
    const family = getComputedStyle(badge).fontFamily;
    expect(family).toContain("sans-serif");
    expect(family).not.toContain("system-ui");
    const css = [...root.querySelectorAll("style")].map((el) => el.textContent).join("\n");
    expect(css).toContain(`12px/20px ${FONT_STACK}`);
  });
});

describe("messages from the panel", () => {
  it("resize sets the panel height; unread shows a badge while closed, cleared on open", () => {
    const { button, panel, panelEl, root } = setup({ label: "Chat" });
    button.click();
    const { frameWin } = readyFrame(panel);

    deliver({ source: "askwell", type: "resize", height: 420 }, APP, frameWin);
    expect(panelEl.style.getPropertyValue("--panel-height")).toBe("420px");

    button.click(); // close
    deliver({ source: "askwell", type: "unread", count: 3 }, APP, frameWin);
    const badge = root.querySelector<HTMLElement>(".badge");
    expect(badge?.hidden).toBe(false);
    expect(badge?.textContent).toBe("3");
    expect(button.getAttribute("aria-label")).toBe("Chat, 3 unread");

    button.click(); // open
    expect(badge?.hidden).toBe(true);
    expect(button.getAttribute("aria-label")).toBe("Chat");
  });

  it.each([
    ["a foreign origin", { source: "askwell", type: "close" }, "https://evil.example", "frame"],
    ["the right origin but another window", { source: "askwell", type: "close" }, APP, "window"],
    ["another source tag", { source: "other", type: "close" }, APP, "frame"],
    ["a loader-direction message", { source: "askwell", type: "opened" }, APP, "frame"],
    ["a bad resize", { source: "askwell", type: "resize", height: -5 }, APP, "frame"],
    ["a string", "close", APP, "frame"],
  ])("ignores %s", (_name, data, origin, from) => {
    const { button, panel, panelEl } = setup();
    button.click();
    const { frameWin } = readyFrame(panel);
    deliver(data, origin, from === "window" ? window : frameWin);
    expect(panel.isOpen).toBe(true);
    expect(panelEl.style.getPropertyValue("--panel-height")).toBe("");
  });
});

describe("animation", () => {
  it.each(["fade", "slide", "scale"] as const)("uses the configured %s animation", (animation) => {
    const { panelEl } = setup({ animation });
    expect(panelEl.dataset.animation).toBe(animation);
  });

  it("skips the animation with prefers-reduced-motion", () => {
    const { panelEl } = setup({ animation: "slide" }, true);
    expect(panelEl.dataset.animation).toBe("none");
  });

  it.each([
    ["bottom-right", "bottom", "right"],
    ["top-left", "top", "left"],
  ] as const)("%s: the panel opens from the button's corner", (position, v, h) => {
    const { panelEl } = setup({ position });
    expect(panelEl.style[v]).toBe("60px");
    expect(panelEl.style[h]).toBe("0px");
  });
});
