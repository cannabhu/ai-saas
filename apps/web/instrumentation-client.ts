import { loadPostHog } from "./lib/posthog/browser";

// Runs before the app hydrates, on every page: start loading PostHog early.
// On /embed loadPostHog returns null without a request, so customers' sites
// never load PostHog. Replay is switched per page by <PostHogReplay />, once
// the page has rendered.
void loadPostHog(window.location.pathname);
