import { readFile } from "node:fs/promises";
import path from "node:path";
import { WIDGET_CORS_HEADERS, WIDGET_HEADERS } from "./widget-headers";

// Built once per deploy: the loader is read at build time and served as a
// static file. `pnpm build` in apps/web builds apps/widget first.
export const dynamic = "force-static";

export async function GET(): Promise<Response> {
  const source = await readFile(
    // apps/widget's build output; `next build` and `next dev` run in apps/web.
    path.join(process.cwd(), "..", "widget", "dist", "widget.js"),
    "utf8",
  );
  return new Response(source, { headers: WIDGET_HEADERS });
}

/** CORS preflight: the loader is public, so any origin may ask (§8, §9 CORS). */
export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: WIDGET_CORS_HEADERS });
}
