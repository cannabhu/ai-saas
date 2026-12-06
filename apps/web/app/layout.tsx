import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { APP_NAME } from "@askwell/shared";
import {
  AFTER_AUTH_PATH,
  AFTER_SIGN_OUT_PATH,
  SIGN_IN_PATH,
  SIGN_UP_PATH,
} from "../lib/auth/routes";
import { PostHogIdentify, PostHogReplay } from "../components/analytics";
import "./globals.css";

export const metadata: Metadata = {
  title: APP_NAME,
  description: `${APP_NAME}: an AI support chat widget for any website.`,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <ClerkProvider
      signInUrl={SIGN_IN_PATH}
      signUpUrl={SIGN_UP_PATH}
      signInFallbackRedirectUrl={AFTER_AUTH_PATH}
      signUpFallbackRedirectUrl={AFTER_AUTH_PATH}
      afterSignOutUrl={AFTER_SIGN_OUT_PATH}
    >
      <html lang="en">
        <body className="min-h-screen antialiased">
          {children}
          <PostHogIdentify />
          <PostHogReplay />
        </body>
      </html>
    </ClerkProvider>
  );
}
