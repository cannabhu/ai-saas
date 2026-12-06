import { describe, expect, it, vi } from "vitest";
import { DEFAULT_WIDGET_CONFIG } from "@askwell/shared";

vi.mock("server-only", () => ({}));

const { blockedSettings } = await import("../../../../lib/widget-config/plan-gate");
const { toColumns } = await import("../../../../lib/widget-config/save");

const CUSTOM = {
  buttonColor: "#1a2b3c",
  position: "top-left",
  label: "Ask us",
  animation: "slide",
  headerText: "Hi there",
  showBadge: false,
} as const;

describe("blockedSettings", () => {
  it("blocks every custom setting on Free", () => {
    expect(blockedSettings(CUSTOM, "free").sort()).toEqual(
      ["animation", "buttonColor", "headerText", "label", "position", "showBadge"].sort(),
    );
  });

  it("allows every setting on Pro", () => {
    expect(blockedSettings(CUSTOM, "pro")).toEqual([]);
  });

  it("lets Free send the default values (nothing to unlock)", () => {
    expect(blockedSettings({ ...DEFAULT_WIDGET_CONFIG }, "free")).toEqual([]);
  });

  it("names only the settings that leave their default", () => {
    expect(blockedSettings({ buttonColor: "#000000", label: "Ask us" }, "free")).toEqual(["label"]);
  });
});

describe("toColumns", () => {
  it("maps each setting to its column", () => {
    expect(toColumns(CUSTOM)).toEqual({
      button_color: "#1a2b3c",
      position: "top-left",
      label: "Ask us",
      animation: "slide",
      header_text: "Hi there",
      show_badge: false,
    });
  });

  it("leaves out settings that aren't sent, and keeps false", () => {
    expect(toColumns({ showBadge: false })).toEqual({ show_badge: false });
  });
});
