/**
 * Which paths need a signed-in owner.
 *
 * Everything not listed here is public: `/`, `/sign-in`, `/sign-up`, `/embed`,
 * `/api/widget/*`, `/api/clerk/webhook`, `/api/posthog-config`, static files.
 *
 * `/embed` (the widget iframe on customers' sites) never touches Clerk: the proxy
 * matcher skips it, and only the dashboard, sign-in and sign-up layouts render
 * `ClerkProvider`, so the iframe loads no clerk-js and calls no Clerk API.
 *
 * A prefix matches the path itself and anything below it (`/dashboard`,
 * `/dashboard/projects/1`), but not a sibling that only shares the letters
 * (`/dashboards`).
 */

export const SIGN_IN_PATH = "/sign-in";
export const SIGN_UP_PATH = "/sign-up";
export const AFTER_AUTH_PATH = "/dashboard";
export const AFTER_SIGN_OUT_PATH = SIGN_IN_PATH;

/** The same `ClerkProvider` props in every layout that renders one (dashboard, sign-in, sign-up). */
export const CLERK_PROVIDER_PROPS = {
  signInUrl: SIGN_IN_PATH,
  signUpUrl: SIGN_UP_PATH,
  signInFallbackRedirectUrl: AFTER_AUTH_PATH,
  signUpFallbackRedirectUrl: AFTER_AUTH_PATH,
  afterSignOutUrl: AFTER_SIGN_OUT_PATH,
} as const;

/** Pages: signed-out visitors are redirected to sign-in. */
export const PROTECTED_PAGE_PREFIXES = ["/dashboard"] as const;

/** Owner API routes: signed-out callers get a 401 JSON error. */
export const OWNER_API_PREFIXES = [
  "/api/projects",
  "/api/knowledge",
  "/api/conversations",
] as const;

function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function isProtectedPage(pathname: string): boolean {
  return matchesPrefix(pathname, PROTECTED_PAGE_PREFIXES);
}

export function isOwnerApiRoute(pathname: string): boolean {
  return matchesPrefix(pathname, OWNER_API_PREFIXES);
}

export type RouteAccess = "public" | "protected-page" | "owner-api";

export function routeAccess(pathname: string): RouteAccess {
  if (isOwnerApiRoute(pathname)) return "owner-api";
  if (isProtectedPage(pathname)) return "protected-page";
  return "public";
}
