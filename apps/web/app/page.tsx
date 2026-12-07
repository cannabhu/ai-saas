import type { Metadata } from "next";
import { APP_NAME } from "@askwell/shared";
import {
  Hero,
  HowItWorks,
  InstallSnippet,
  LandingFooter,
  LandingHeader,
  LiveDemo,
  Pricing,
} from "../components/landing";
import { BackToTop } from "../components/motion";

export const metadata: Metadata = {
  title: `${APP_NAME}: AI support chat for any website`,
  description: `${APP_NAME} turns your docs into a chat widget that answers your website visitors.`,
};

/** Where the sample snippet says the widget is served from. */
const APP_ORIGIN = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://your-app-url";

export default function HomePage() {
  return (
    <div className="dark relative min-h-screen overflow-x-clip bg-background text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[40rem] bg-[radial-gradient(50rem_30rem_at_50%_-10%,var(--aw-backdrop-1),transparent_70%)]"
      />
      <LandingHeader />
      <main className="relative">
        <Hero />
        <HowItWorks />
        <LiveDemo />
        <Pricing />
        <InstallSnippet origin={APP_ORIGIN} />
      </main>
      <LandingFooter />
      <BackToTop />
    </div>
  );
}
