import { loadPostHog, syncReplay } from "./lib/posthog/browser";

// Runs before the app hydrates, on every page. On /embed loadPostHog returns
// null without a request, so customers' sites never load PostHog.
void loadPostHog(window.location.pathname).then((posthog) => {
  if (posthog) syncReplay(posthog, window.location.pathname);
});

/** Client navigations: start or stop replay for the page being opened. */
export function onRouterTransitionStart(url: string): void {
  const { pathname } = new URL(url, window.location.href);
  void loadPostHog(pathname).then((posthog) => {
    if (posthog) syncReplay(posthog, pathname);
  });
}
