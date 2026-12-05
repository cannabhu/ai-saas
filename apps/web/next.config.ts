import type { NextConfig } from "next";

/**
 * Framing (project.md §9 Clickjacking): only /embed may be framed by other
 * sites, because the widget loader opens it in an iframe on customers' pages.
 * Every other path may be framed only by this app.
 */
export const EMBED_FRAME_HEADERS = [{ key: "Content-Security-Policy", value: "frame-ancestors *" }];
export const DEFAULT_FRAME_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
];

const nextConfig: NextConfig = {
  transpilePackages: ["@askwell/shared"],
  async headers() {
    return [
      // Everything except /embed and /embed/…: the lookahead skips them, so
      // they never get X-Frame-Options (which can't be overridden per path).
      { source: "/:path((?!embed(?:/|$)).*)", headers: DEFAULT_FRAME_HEADERS },
      { source: "/embed", headers: EMBED_FRAME_HEADERS },
      { source: "/embed/:path*", headers: EMBED_FRAME_HEADERS },
    ];
  },
};

export default nextConfig;
