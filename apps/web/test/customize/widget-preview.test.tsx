import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DEFAULT_WIDGET_CONFIG } from "@askwell/shared";
import { textColorFor as widgetTextColorFor } from "../../../widget/src/button";
import { textColorFor } from "../../components/customize/text-color";
import {
  WidgetPreview,
  closedTransform,
  cornerLayout,
} from "../../components/customize/widget-preview";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("textColorFor", () => {
  it.each(["#000000", "#ffffff", "#2e86ab", "#ffeb3b", "#777777", "#808080", "#e91e63"])(
    "matches the real widget's text color for %s",
    (hex) => {
      expect(textColorFor(hex)).toBe(widgetTextColorFor(hex));
    },
  );
});

describe("cornerLayout", () => {
  it("puts the button 20 px from its corner and the panel 60 px past it", () => {
    expect(cornerLayout("bottom-right")).toMatchObject({
      button: { bottom: 20, right: 20 },
      panel: { bottom: 80, right: 20 },
    });
    expect(cornerLayout("top-left")).toMatchObject({
      button: { top: 20, left: 20 },
      panel: { top: 80, left: 20 },
    });
  });
});

describe("closedTransform", () => {
  it("matches the real panel's start state for each animation", () => {
    expect(closedTransform("fade", "bottom")).toBe("none");
    expect(closedTransform("slide", "bottom")).toBe("translateY(16px)");
    expect(closedTransform("slide", "top")).toBe("translateY(-16px)");
    expect(closedTransform("scale", "bottom")).toBe("scale(0.92)");
  });
});

describe("WidgetPreview", () => {
  it("replays the open animation: closed with the animation's transform, then open", () => {
    vi.useFakeTimers();
    render(<WidgetPreview config={{ ...DEFAULT_WIDGET_CONFIG, animation: "slide" }} />);
    const panel = screen.getByTestId("preview-panel");
    expect(panel.getAttribute("data-open")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Replay animation" }));
    expect(panel.getAttribute("data-open")).toBe("false");
    expect(panel.style.transform).toBe("translateY(16px)");
    expect(panel.style.opacity).toBe("0");

    act(() => vi.advanceTimersByTime(300));
    expect(panel.getAttribute("data-open")).toBe("true");
    expect(panel.style.transform).toBe("none");
  });

  it("closes and reopens the panel from the preview button", () => {
    vi.useFakeTimers();
    render(<WidgetPreview config={{ ...DEFAULT_WIDGET_CONFIG }} />);
    const panel = screen.getByTestId("preview-panel");
    fireEvent.click(screen.getByTestId("preview-button"));
    expect(panel.getAttribute("data-open")).toBe("false");
    fireEvent.click(screen.getByTestId("preview-button"));
    act(() => vi.advanceTimersByTime(300));
    expect(panel.getAttribute("data-open")).toBe("true");
  });

  it("renders the label and header as text, never HTML", () => {
    render(
      <WidgetPreview
        config={{ ...DEFAULT_WIDGET_CONFIG, label: "<b>x</b>", headerText: "<img src=x>" }}
      />,
    );
    expect(screen.getByTestId("preview-button").textContent).toBe("<b>x</b>");
    expect(document.querySelector("[data-testid=preview-panel] img")).toBeNull();
  });
});

describe("preview font", () => {
  it("uses the real widget's font stack, without system-ui", async () => {
    const { WIDGET_FONT_STACK } = await import("../../components/customize/widget-preview");
    expect(WIDGET_FONT_STACK).not.toMatch(/system-ui/);
    expect(WIDGET_FONT_STACK.trim().endsWith("sans-serif")).toBe(true);
  });
});
