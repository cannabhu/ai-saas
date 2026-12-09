import type { ReactNode } from "react";
import { Logo } from "../../components/landing/logo";

/**
 * The frame for sign-in and sign-up (sign-up imports it from here): always dark, with
 * the landing page's backdrop, the logo (linking to /) above a centred Clerk card. The
 * `dark` class pins the dark tokens, so the dashboard's theme cookie doesn't apply.
 * `data-canvas` gives the root the same dark canvas (globals.css), for overscroll.
 */
export function AuthShell({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div
      data-testid="auth-shell"
      data-canvas="dark"
      className="dark relative min-h-dvh overflow-x-clip bg-background text-foreground"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[40rem] bg-[radial-gradient(50rem_30rem_at_50%_-10%,var(--aw-backdrop-1),transparent_70%)]"
      />
      <main className="relative flex min-h-dvh flex-col items-center justify-center gap-8 px-4 py-10">
        <Logo />
        {children}
      </main>
    </div>
  );
}
