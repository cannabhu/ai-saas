import Link from "next/link";
import { APP_NAME } from "@askwell/shared";
import { Logo } from "./logo";
import { SIGN_UP_HREF } from "./links";

export function LandingFooter() {
  return (
    <footer className="border-t border-border px-4 py-10 sm:px-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <Logo />
          <p className="text-xs text-muted">AI support chat for any website.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
          <a href="#how-it-works" className="hover:text-foreground">
            How it works
          </a>
          <a href="#pricing" className="hover:text-foreground">
            Pricing
          </a>
          <Link href="/sign-in" className="hover:text-foreground">
            Sign in
          </Link>
          <Link href={SIGN_UP_HREF} className="hover:text-foreground">
            Sign up
          </Link>
        </nav>
      </div>
      <p className="mx-auto mt-8 max-w-5xl text-xs text-muted">
        © {new Date().getFullYear()} {APP_NAME}
      </p>
    </footer>
  );
}
