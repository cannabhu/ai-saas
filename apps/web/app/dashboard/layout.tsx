import type { Metadata } from "next";
import type { ReactNode } from "react";
import { redirect, unstable_rethrow } from "next/navigation";
import { ClerkProvider } from "@clerk/nextjs";
import { APP_NAME } from "@askwell/shared";
import { PostHogIdentify } from "../../components/analytics";
import { Sidebar } from "../../components/dashboard/sidebar";
import { ThemeProvider } from "../../components/dashboard/theme-provider";
import { TopBar } from "../../components/dashboard/top-bar";
import { ErrorState } from "../../components/ui/error-state";
import { CLERK_PROVIDER_PROPS, SIGN_IN_PATH } from "../../lib/auth/routes";
import { ensureAccount } from "../../lib/accounts/ensure-account";
import { NotSignedInError } from "../../lib/supabase";
import { themeInitScript } from "../../lib/theme";
import { readTheme } from "../../lib/theme/server";

export const metadata: Metadata = {
  title: `Dashboard · ${APP_NAME}`,
};

/** Creates the owner's account on their first dashboard load. False if that failed. */
async function accountReady(): Promise<boolean> {
  try {
    await ensureAccount();
    return true;
  } catch (error) {
    // Next's own signals (dynamic rendering, redirect, notFound…) must propagate.
    unstable_rethrow(error);
    // The proxy already sends signed-out visitors to sign-in; this is a fallback.
    if (error instanceof NotSignedInError) redirect(SIGN_IN_PATH);
    console.error("ensureAccount failed", error);
    return false;
  }
}

export default async function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [ready, theme] = await Promise.all([accountReady(), readTheme()]);
  // The dashboard's own ClerkProvider: the root layout has none, to keep Clerk out of /embed.
  return (
    <ClerkProvider {...CLERK_PROVIDER_PROPS}>
      {/* Puts the theme on <html> before the first paint: no flash of the wrong theme. */}
      <script dangerouslySetInnerHTML={{ __html: themeInitScript(theme) }} />
      <ThemeProvider initial={theme}>
        <div className="mx-auto flex min-h-dvh w-full max-w-[90rem] gap-4 p-2 md:p-4">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <TopBar />
            <main className="min-w-0 flex-1 px-1 pb-6 md:px-2">
              {ready ? (
                children
              ) : (
                <ErrorState
                  title="We couldn't load your account"
                  description="Please reload the page. If it keeps happening, try again in a few minutes."
                />
              )}
            </main>
          </div>
        </div>
      </ThemeProvider>
      <PostHogIdentify />
    </ClerkProvider>
  );
}
