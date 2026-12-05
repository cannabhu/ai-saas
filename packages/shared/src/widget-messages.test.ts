import { describe, expect, it } from "vitest";
import {
  LOADER_MESSAGE_TYPES,
  MAX_WIDGET_PANEL_HEIGHT,
  PANEL_MESSAGE_TYPES,
  isLoaderMessage,
  isPanelMessage,
  parseWidgetMessage,
  widgetMessage,
} from "./index";
import type { WidgetMessage } from "./index";

const VALID: WidgetMessage[] = [
  { source: "askwell", type: "ready" },
  { source: "askwell", type: "close" },
  { source: "askwell", type: "resize", height: 480 },
  { source: "askwell", type: "resize", height: 0 },
  { source: "askwell", type: "resize", height: 512.5 },
  { source: "askwell", type: "unread", count: 0 },
  { source: "askwell", type: "unread", count: 3 },
  { source: "askwell", type: "opened" },
];

describe("parseWidgetMessage", () => {
  it.each(VALID)("accepts %j", (message) => {
    expect(parseWidgetMessage(message)).toEqual(message);
  });

  it("covers every message type", () => {
    const covered = new Set(VALID.map((m) => m.type));
    expect([...covered].sort()).toEqual([...PANEL_MESSAGE_TYPES, ...LOADER_MESSAGE_TYPES].sort());
  });

  it("drops unknown extra fields instead of refusing", () => {
    expect(parseWidgetMessage({ source: "askwell", type: "close", extra: 1 })).toEqual({
      source: "askwell",
      type: "close",
    });
  });

  it.each([
    ["wrong source", { source: "other-widget", type: "close" }],
    ["missing source", { type: "close" }],
    ["unknown type", { source: "askwell", type: "navigate", url: "https://evil.test" }],
    ["missing type", { source: "askwell" }],
    ["negative height", { source: "askwell", type: "resize", height: -1 }],
    ["huge height", { source: "askwell", type: "resize", height: MAX_WIDGET_PANEL_HEIGHT + 1 }],
    ["NaN height", { source: "askwell", type: "resize", height: Number.NaN }],
    ["infinite height", { source: "askwell", type: "resize", height: Number.POSITIVE_INFINITY }],
    ["string height", { source: "askwell", type: "resize", height: "480" }],
    ["missing height", { source: "askwell", type: "resize" }],
    ["negative count", { source: "askwell", type: "unread", count: -1 }],
    ["fractional count", { source: "askwell", type: "unread", count: 1.5 }],
    ["missing count", { source: "askwell", type: "unread" }],
  ])("returns null for %s", (_name, data) => {
    expect(parseWidgetMessage(data)).toBeNull();
  });

  it.each([null, undefined, "close", 42, true, [], ["askwell", "close"], JSON.stringify(VALID[0])])(
    "returns null for non-object %j",
    (data) => {
      expect(parseWidgetMessage(data)).toBeNull();
    },
  );
});

describe("direction guards", () => {
  it("splits messages by sender", () => {
    for (const message of VALID) {
      const fromPanel = (PANEL_MESSAGE_TYPES as readonly string[]).includes(message.type);
      expect(isPanelMessage(message), message.type).toBe(fromPanel);
      expect(isLoaderMessage(message), message.type).toBe(!fromPanel);
    }
  });
});

describe("widgetMessage", () => {
  it("adds the source tag and round-trips through the parser", () => {
    const message = widgetMessage({ type: "resize", height: 320 });
    expect(message).toEqual({ source: "askwell", type: "resize", height: 320 });
    expect(parseWidgetMessage(message)).toEqual(message);
  });
});
