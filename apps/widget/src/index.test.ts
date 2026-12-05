import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_WIDGET_CONFIG, type GetWidgetConfigResponse } from "@askwell/shared";
import { HOST_ATTRIBUTE } from "./button";
import { init, readScript } from "./index";

const ORIGIN = "https://app.example.test";

function scriptTag(attrs: Record<string, string>): HTMLScriptElement {
  const s = document.createElement("script");
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  return s;
}

function mockConfig(body: unknown, status = 200) {
  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const ok = (config = DEFAULT_WIDGET_CONFIG): GetWidgetConfigResponse => ({ config: { ...config } });

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("readScript", () => {
  it("reads data-key and the app origin from the script's own src", () => {
    const s = scriptTag({ src: `${ORIGIN}/widget.js?v=1`, "data-key": "pk_abc" });
    expect(readScript(s)).toEqual({ key: "pk_abc", origin: ORIGIN });
  });

  it("is null without a key, a src, or a script", () => {
    expect(readScript(scriptTag({ src: `${ORIGIN}/widget.js` }))).toBeNull();
    expect(readScript(scriptTag({ src: `${ORIGIN}/widget.js`, "data-key": "  " }))).toBeNull();
    expect(readScript(scriptTag({ "data-key": "pk_abc" }))).toBeNull();
    expect(readScript(null)).toBeNull();
  });
});

describe("init", () => {
  it("fetches the config for the key from the script's origin", async () => {
    const fetchMock = mockConfig(ok());
    await init(scriptTag({ src: `${ORIGIN}/widget.js`, "data-key": "pk_a b" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${ORIGIN}/api/widget/config?key=pk_a%20b`);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ credentials: "omit" });
  });

  it("renders one host element with the button inside a shadow root", async () => {
    mockConfig(ok());
    const rendered = await init(scriptTag({ src: `${ORIGIN}/widget.js`, "data-key": "pk_abc" }));

    const hosts = document.querySelectorAll(`[${HOST_ATTRIBUTE}]`);
    expect(hosts).toHaveLength(1);
    expect(document.body.children).toHaveLength(1);
    expect(document.querySelector("button")).toBeNull(); // not in the light DOM
    const button = hosts[0]?.shadowRoot?.querySelector("button");
    expect(button).toBe(rendered?.button);
    expect(button?.type).toBe("button");
    expect(button?.textContent).toBe(DEFAULT_WIDGET_CONFIG.label);
    expect(document.head.querySelector("style")).toBeNull(); // no global CSS
  });

  it.each([
    ["bad key (404)", () => mockConfig({ error: { code: "not_found", message: "x" } }, 404)],
    ["server error", () => mockConfig({}, 500)],
    ["network error", () => vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("x")))],
    [
      "malformed config",
      () => mockConfig({ config: { ...DEFAULT_WIDGET_CONFIG, buttonColor: "red;}" } }),
    ],
  ])("%s: renders nothing, warns once, never throws", async (_name, setup) => {
    setup();
    await expect(
      init(scriptTag({ src: `${ORIGIN}/widget.js`, "data-key": "pk_bad" })),
    ).resolves.toBeNull();
    expect(document.body.children).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("missing data-key: no request, nothing rendered, one warning", async () => {
    const fetchMock = mockConfig(ok());
    await expect(init(scriptTag({ src: `${ORIGIN}/widget.js` }))).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.body.children).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("loaded twice: still one button", async () => {
    mockConfig(ok());
    const s = scriptTag({ src: `${ORIGIN}/widget.js`, "data-key": "pk_abc" });
    await init(s);
    await init(s);
    expect(document.querySelectorAll(`[${HOST_ATTRIBUTE}]`)).toHaveLength(1);
  });
});
