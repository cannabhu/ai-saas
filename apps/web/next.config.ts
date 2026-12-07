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

/**
 * Sent on every response (project.md §9).
 * - HSTS: HTTPS only for two years, subdomains included.
 * - nosniff: no MIME sniffing (the loader is served as JavaScript explicitly).
 * - Referrer-Policy: other origins get the origin only, never the path.
 * - Permissions-Policy: denies device and sensor features the app never uses, for
 *   the page and anything it frames. Left allowed on purpose: `payment` (Clerk
 *   Billing's checkout), `publickey-credentials-*` (Clerk passkeys) and clipboard
 *   (the install page's copy button).
 */
export const PERMISSIONS_POLICY = [
  "accelerometer=()",
  "camera=()",
  "display-capture=()",
  "geolocation=()",
  "gyroscope=()",
  "hid=()",
  "magnetometer=()",
  "microphone=()",
  "midi=()",
  "serial=()",
  "usb=()",
  "xr-spatial-tracking=()",
].join(", ");

export const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
];

const nextConfig: NextConfig = {
  transpilePackages: ["@askwell/shared"],
  async headers() {
    return [
      { source: "/(.*)", headers: SECURITY_HEADERS },
      // Everything except /embed and /embed/…: the lookahead skips them, so
      // they never get X-Frame-Options (which can't be overridden per path).
      { source: "/:path((?!embed(?:/|$)).*)", headers: DEFAULT_FRAME_HEADERS },
      { source: "/embed", headers: EMBED_FRAME_HEADERS },
      { source: "/embed/:path*", headers: EMBED_FRAME_HEADERS },
    ];
  },
};

export default nextConfig;
