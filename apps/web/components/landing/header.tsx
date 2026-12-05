import Link from "next/link";
import { buttonClasses } from "../ui";
import { Logo } from "./logo";
import { SIGN_UP_HREF } from "./links";

export function LandingHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/60 backdrop-blur-glass">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <a
            href="#pricing"
            className="hidden rounded-control px-3 py-2 text-sm text-muted hover:text-foreground sm:inline-block"
          >
            Pricing
          </a>
          <Link href="/sign-in" className={buttonClasses("ghost", "sm")}>
            Sign in
          </Link>
          <Link href={SIGN_UP_HREF} className={buttonClasses("primary", "sm")}>
            Start free
          </Link>
        </nav>
      </div>
    </header>
  );
}
