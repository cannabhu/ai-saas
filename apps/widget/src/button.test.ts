import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_WIDGET_CONFIG, WIDGET_POSITIONS, type WidgetConfig } from "@askwell/shared";
import { FONT_STACK, renderButton, textColorFor } from "./button";
import { parseConfigResponse } from "./config";

afterEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

const config = (over: Partial<WidgetConfig> = {}): WidgetConfig => ({
  ...DEFAULT_WIDGET_CONFIG,
  ...over,
});

describe("renderButton", () => {
  it("uses the config color, label and a readable text color", () => {
    const { button } = renderButton(config({ buttonColor: "#ff5500", label: "Ask us" }));
    expect(button.style.background).toBe("rgb(255, 85, 0)");
    expect(button.style.color).toBe("rgb(0, 0, 0)");
    expect(button.textContent).toBe("Ask us");

    document.body.innerHTML = "";
    const dark = renderButton(config({ buttonColor: "#000000" })).button;
    expect(dark.style.color).toBe("rgb(255, 255, 255)");
  });

  it.each(WIDGET_POSITIONS)("pins the host to the %s corner", (position) => {
    const { host } = renderButton(config({ position }));
    const [v, h] = position.split("-") as ["top" | "bottom", "left" | "right"];
    expect(host.style.position).toBe("fixed");
    expect(host.style[v]).toBe("20px");
    expect(host.style[v === "top" ? "bottom" : "top"]).toBe("auto");
    expect(host.style[h]).toBe("20px");
    expect(host.style[h === "left" ? "right" : "left"]).toBe("auto");
  });

  it("sets the label as text, never HTML", () => {
    const { button, root } = renderButton(config({ label: "<img src=x onerror=alert(1)>" }));
    expect(root.querySelector("img")).toBeNull();
    expect(button.textContent).toBe("<img src=x onerror=alert(1)>");
  });

  it("has an accessible name and a focus ring, and fits 375 px", () => {
    const { button, root } = renderButton(config({ label: "Chat with us" }));
    expect(button.getAttribute("type")).toBe("button");
    expect(button.textContent?.trim()).toBe("Chat with us"); // the icon is aria-hidden
    expect(root.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    const css = root.querySelector("style")?.textContent ?? "";
    expect(css).toContain(".button:focus-visible");
    expect(css).toContain("max-width: calc(100vw - 40px)");
  });

  it("keeps host page styles out: styles live in the shadow root and reset with all: initial", () => {
    const pageStyle = document.createElement("style");
    pageStyle.textContent =
      "button { background: red !important; font-size: 40px; } * { color: lime; }";
    document.head.appendChild(pageStyle);

    const { host, root, button } = renderButton(config());
    expect(host.shadowRoot).toBe(root);
    expect(root.querySelector("style")?.textContent).toContain(":host { all: initial; }");
    // Page selectors can't reach into the shadow root.
    expect(document.querySelectorAll("button")).toHaveLength(0);
    expect(getComputedStyle(button).fontSize).not.toBe("40px");
    expect(document.head.querySelectorAll("style")).toHaveLength(1); // only the page's own
  });
});

describe("button font", () => {
  it("sets the widget font on the button and the label themselves, with a sans-serif fallback", () => {
    const pageStyle = document.createElement("style");
    pageStyle.textContent = "* { font-family: monospace; } button { font: inherit; }";
    document.head.appendChild(pageStyle);

    const { root, button } = renderButton(config({ label: "Chat with us" }));
    const label = root.querySelector<HTMLElement>(".label");
    expect(label).not.toBeNull();
    for (const el of [button, label as HTMLElement]) {
      const family = getComputedStyle(el).fontFamily;
      expect(family).toContain("sans-serif");
      expect(family).not.toContain("monospace");
      expect(family).not.toContain("system-ui");
    }
    expect(FONT_STACK.endsWith("sans-serif")).toBe(true);
    expect(FONT_STACK).not.toContain("system-ui");
  });
});

describe("textColorFor", () => {
  it("picks black on light colors and white on dark ones", () => {
    expect(textColorFor("#ffffff")).toBe("#000000");
    expect(textColorFor("#fde047")).toBe("#000000");
    expect(textColorFor("#000000")).toBe("#ffffff");
    expect(textColorFor("#1d4ed8")).toBe("#ffffff");
  });
});

describe("parseConfigResponse", () => {
  it("accepts the GetWidgetConfigResponse shape", () => {
    expect(parseConfigResponse({ config: DEFAULT_WIDGET_CONFIG })).toEqual(DEFAULT_WIDGET_CONFIG);
  });

  it.each([
    null,
    "x",
    {},
    { config: null },
    { config: { ...DEFAULT_WIDGET_CONFIG, buttonColor: "red" } },
    { config: { ...DEFAULT_WIDGET_CONFIG, buttonColor: "#000;background:url(x)" } },
    { config: { ...DEFAULT_WIDGET_CONFIG, position: "middle" } },
    { config: { ...DEFAULT_WIDGET_CONFIG, label: "" } },
    { config: { ...DEFAULT_WIDGET_CONFIG, animation: "spin" } },
    { config: { ...DEFAULT_WIDGET_CONFIG, showBadge: "yes" } },
  ])("rejects %j", (body) => {
    expect(parseConfigResponse(body)).toBeNull();
  });
});
