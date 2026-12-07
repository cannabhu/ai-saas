import type { ReactNode } from "react";
import { Reveal } from "../motion";

type SectionProps = {
  id: string;
  eyebrow: string;
  title: string;
  intro?: string;
  children: ReactNode;
};

/** A landing page section with a revealed heading. */
export function Section({ id, eyebrow, title, intro, children }: SectionProps) {
  const headingId = `${id}-heading`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28"
    >
      <div className="mx-auto max-w-5xl">
        <Reveal className="mx-auto mb-12 max-w-2xl text-center">
          <p className="text-xs font-medium tracking-[0.2em] text-muted uppercase">{eyebrow}</p>
          <h2 id={headingId} className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            {title}
          </h2>
          {intro ? <p className="mt-4 text-muted">{intro}</p> : null}
        </Reveal>
        {children}
      </div>
    </section>
  );
}
