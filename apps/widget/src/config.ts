import type {
  GetWidgetConfigResponse,
  WidgetAnimation,
  WidgetConfig,
  WidgetPosition,
} from "@askwell/shared";

// Only types come from @askwell/shared, so nothing (zod included) is bundled from it.
const POSITIONS: readonly WidgetPosition[] = [
  "bottom-right",
  "bottom-left",
  "top-right",
  "top-left",
];
const ANIMATIONS: readonly WidgetAnimation[] = ["fade", "slide", "scale"];
const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Checks the config route's answer before any of it reaches the page. The
 * color goes into a style, so it must be a plain hex color; the label is set
 * as text, never HTML. Returns null for anything unexpected.
 */
export function parseConfigResponse(body: unknown): WidgetConfig | null {
  if (!body || typeof body !== "object") return null;
  const config = (body as Partial<GetWidgetConfigResponse>).config;
  if (!config || typeof config !== "object") return null;
  const { buttonColor, position, label, animation, headerText, showBadge } = config;
  if (typeof buttonColor !== "string" || !HEX.test(buttonColor)) return null;
  if (!POSITIONS.includes(position)) return null;
  if (typeof label !== "string" || label.trim() === "") return null;
  if (typeof headerText !== "string" || typeof showBadge !== "boolean") return null;
  if (!ANIMATIONS.includes(animation)) return null;
  return { buttonColor, position, label, animation, headerText, showBadge };
}

/** Fetches `{origin}/api/widget/config?key=…`. Null on a bad key or any failure. */
export async function fetchConfig(origin: string, key: string): Promise<WidgetConfig | null> {
  const url = `${origin}/api/widget/config?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, { credentials: "omit", headers: { accept: "application/json" } });
  if (!res.ok) return null;
  return parseConfigResponse(await res.json());
}
