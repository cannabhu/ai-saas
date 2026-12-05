import "server-only";
import { headers } from "next/headers";

/** Environment variables (process.env by default; injected in tests). */
export type Env = Readonly<Record<string, string | undefined>>;

const withoutTrailingSlash = (url: string) => url.replace(/\/+$/, "");

/** The request's origin, from the Host and X-Forwarded-Proto headers. */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto")?.split(",")[0]?.trim() ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * The app's public base URL, with no trailing slash (docs/project.md §11):
 * 1. NEXT_PUBLIC_APP_URL when set;
 * 2. on Vercel, the branch URL (stable per branch) or the deployment URL,
 *    because previews have no fixed URL;
 * 3. otherwise the request's origin.
 */
export async function getAppUrl(env: Env = process.env): Promise<string> {
  const configured = env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return withoutTrailingSlash(configured);

  const vercelHost = env.VERCEL_BRANCH_URL?.trim() || env.VERCEL_URL?.trim();
  if (vercelHost) return `https://${withoutTrailingSlash(vercelHost)}`;

  return requestOrigin();
}

/** True on Vercel preview deployments (password-protected). */
export function isPreviewDeployment(env: Env = process.env) {
  return env.VERCEL_ENV === "preview";
}
