function under(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** /embed runs inside customers' sites: PostHog never loads there. */
export function isEmbedPath(pathname: string): boolean {
  return under(pathname, "/embed");
}

/** Session replay only on the landing page and the dashboard (project.md §6.11). */
export function isReplayPath(pathname: string): boolean {
  return pathname === "/" || under(pathname, "/dashboard");
}
