import Link from "next/link";
import { APP_NAME } from "@askwell/shared";
import { buttonClasses } from "../ui";
import { SIGN_UP_HREF } from "./links";
import { CursorSpotlight, MagneticButton, Reveal } from "../motion";

export function Hero() {
  return (
    <CursorSpotlight intensity="strong" className="px-4 pt-20 pb-16 sm:px-6 sm:pt-28">
      <section aria-labelledby="hero-heading">
        <div className="mx-auto max-w-3xl text-center">
          <Reveal>
            <p className="inline-flex items-center gap-2 rounded-pill border border-border bg-glass px-3 py-1 text-xs text-muted backdrop-blur-glass">
              <span aria-hidden="true" className="size-1.5 rounded-pill bg-foreground" />
              AI support chat for any website
            </p>
          </Reveal>
          <Reveal delay={100}>
            <h1
              id="hero-heading"
              className="mt-6 text-4xl font-semibold tracking-tight text-balance sm:text-6xl"
            >
              Answer every visitor question, even while you sleep.
            </h1>
          </Reveal>
          <Reveal delay={200}>
            <p className="mx-auto mt-6 max-w-xl text-lg text-pretty text-muted">
              {APP_NAME} turns your docs into a chat widget that answers visitors on your site. Add
              what you know, paste one script tag, done.
            </p>
          </Reveal>
          <Reveal delay={300}>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <MagneticButton>
                <Link href={SIGN_UP_HREF} className={buttonClasses("primary", "md", "h-11 px-6")}>
                  Start free
                </Link>
              </MagneticButton>
              <MagneticButton>
                <a href="#how-it-works" className={buttonClasses("secondary", "md", "h-11 px-6")}>
                  See how it works
                </a>
              </MagneticButton>
            </div>
            <p className="mt-4 text-xs text-muted">Free plan. No credit card.</p>
          </Reveal>
        </div>
      </section>
    </CursorSpotlight>
  );
}
