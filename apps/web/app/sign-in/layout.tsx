import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { PostHogIdentify } from "../../components/analytics";
import { CLERK_PROVIDER_PROPS } from "../../lib/auth/routes";

/**
 * Sign in uses Clerk, so it renders its own ClerkProvider (the root layout has none,
 * to keep Clerk out of /embed). PostHogIdentify here resets PostHog after sign-out,
 * which lands on /sign-in.
 */
export default function SignInLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <ClerkProvider {...CLERK_PROVIDER_PROPS}>
      {children}
      <PostHogIdentify />
    </ClerkProvider>
  );
}
