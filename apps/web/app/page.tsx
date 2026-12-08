import type { Metadata } from "next";
import { connection } from "next/server";
import { APP_NAME } from "@askwell/shared";
import {
  Hero,
  HowItWorks,
  InstallSnippet,
  LandingFooter,
  LandingHeader,
  LandingWidget,
  LiveDemo,
  Pricing,
} from "../components/landing";
import { BackToTop } from "../components/motion";
import { landingWidgetKey } from "../lib/landing/widget-key";

export const metadata: Metadata = {
  title: `${APP_NAME}: AI support chat for any website`,
  description: `${APP_NAME} turns your docs into a chat widget that answers your website visitors.`,
};

/** Where the sample snippet says the widget is served from. */
const APP_ORIGIN = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://your-app-url";

export default async function HomePage() {
  // Read LANDING_WIDGET_KEY per request (it's per-environment server config), so the
  // page renders on demand rather than baking the key in at build time.
  await connection();
  const widgetKey = landingWidgetKey();

  return (
    <div
      data-canvas="dark"
      className="dark relative flex min-h-dvh flex-col overflow-x-clip bg-background text-foreground"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[40rem] bg-[radial-gradient(50rem_30rem_at_50%_-10%,var(--aw-backdrop-1),transparent_70%)]"
      />
      <LandingHeader />
      <main className="relative flex-1">
        <Hero />
        <HowItWorks />
        <LiveDemo live={widgetKey !== null} />
        <Pricing />
        <InstallSnippet origin={APP_ORIGIN} />
      </main>
      <LandingFooter />
      {/* With the real widget in the bottom-right corner (20px offset, 48px button),
          back-to-top moves up above it instead of covering it. */}
      <BackToTop className={widgetKey ? "bottom-24! sm:bottom-24!" : undefined} />
      {widgetKey ? <LandingWidget widgetKey={widgetKey} /> : null}
    </div>
  );
}
