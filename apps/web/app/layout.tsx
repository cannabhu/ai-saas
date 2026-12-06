import type { Metadata } from "next";
import type { ReactNode } from "react";
import { APP_NAME } from "@askwell/shared";
import { PostHogReplay } from "../components/analytics";
import "./globals.css";

export const metadata: Metadata = {
  title: APP_NAME,
  description: `${APP_NAME}: an AI support chat widget for any website.`,
};

/**
 * No ClerkProvider here: /embed (the widget iframe on customers' sites) must not
 * load Clerk. The dashboard, sign-in and sign-up layouts each render their own.
 */
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        {children}
        <PostHogReplay />
      </body>
    </html>
  );
}
