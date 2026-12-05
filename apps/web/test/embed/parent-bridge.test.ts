import { describe, expect, it, vi } from "vitest";
import { createParentBridge, parseParentOrigin } from "../../components/embed";
import { fakeParent, fakeWindow } from "./helpers";

const HOST = "https://shop.example";

function setup() {
  const parent = fakeParent();
  const win = fakeWindow(parent);
  const bridge = createParentBridge(HOST, win as unknown as Window);
  return { parent, win, bridge };
}

describe("createParentBridge", () => {
  it("posts tagged messages to the exact parent origin, never *", () => {
    const { parent, bridge } = setup();
    bridge.post({ type: "ready" });
    bridge.post({ type: "unread", count: 2 });
    expect(parent.postMessage.mock.calls).toEqual([
      [{ source: "askwell", type: "ready" }, HOST],
      [{ source: "askwell", type: "unread", count: 2 }, HOST],
    ]);
    for (const [, target] of parent.postMessage.mock.calls) expect(target).not.toBe("*");
  });

  it("delivers a valid loader message from the parent origin", () => {
    const { win, bridge } = setup();
    const onMessage = vi.fn();
    bridge.listen(onMessage);
    win.dispatch({ source: "askwell", type: "opened" }, HOST);
    expect(onMessage).toHaveBeenCalledWith({ source: "askwell", type: "opened" });
  });

  it.each([
    ["a foreign origin", { source: "askwell", type: "opened" }, "https://evil.example"],
    ["a lookalike origin", { source: "askwell", type: "opened" }, "https://shop.example.evil.test"],
    ["another source tag", { source: "other", type: "opened" }, HOST],
    ["an unknown type", { source: "askwell", type: "hack" }, HOST],
    ["a panel-only type", { source: "askwell", type: "close" }, HOST],
    ["a string", "opened", HOST],
    ["null", null, HOST],
  ])("ignores %s", (_name, data, origin) => {
    const { win, bridge } = setup();
    const onMessage = vi.fn();
    bridge.listen(onMessage);
    win.dispatch(data, origin);
    expect(onMessage).not.toHaveBeenCalled();
  });

  it("ignores a message from another window, even with the right origin", () => {
    const { win, bridge } = setup();
    const onMessage = vi.fn();
    bridge.listen(onMessage);
    win.dispatch({ source: "askwell", type: "opened" }, HOST, {});
    expect(onMessage).not.toHaveBeenCalled();
  });

  it("stops listening after unsubscribe", () => {
    const { win, bridge } = setup();
    const onMessage = vi.fn();
    bridge.listen(onMessage)();
    win.dispatch({ source: "askwell", type: "opened" }, HOST);
    expect(onMessage).not.toHaveBeenCalled();
  });
});

describe("parseParentOrigin", () => {
  it("normalizes an http(s) URL to its origin", () => {
    expect(parseParentOrigin("https://shop.example/path?q=1")).toBe("https://shop.example");
    expect(parseParentOrigin("http://localhost:8080")).toBe("http://localhost:8080");
  });

  it.each([
    undefined,
    null,
    "",
    "*",
    "not a url",
    "javascript:alert(1)",
    "data:text/html,x",
    "file:///etc",
  ])("rejects %j", (raw) => {
    expect(parseParentOrigin(raw)).toBeNull();
  });
});
