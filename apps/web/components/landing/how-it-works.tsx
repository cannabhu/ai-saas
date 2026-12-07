import { Panel } from "../ui";
import { Reveal, TiltCard } from "../motion";
import { Section } from "./section";

const STEPS = [
  {
    title: "Add your info",
    body: "Upload a PDF, Markdown or text file, or paste text. That's what your bot knows.",
  },
  {
    title: "Paste one script tag",
    body: "Copy the snippet from your dashboard into your site. The chat button appears.",
  },
  {
    title: "The bot answers visitors",
    body: "Visitors ask questions and get answers from your content. You read every chat.",
  },
] as const;

export function HowItWorks() {
  return (
    <Section id="how-it-works" eyebrow="How it works" title="Live on your site in minutes">
      <ol className="grid gap-4 md:grid-cols-3">
        {STEPS.map((step, i) => (
          <li key={step.title}>
            <Reveal delay={i * 120} className="h-full">
              <TiltCard>
                <Panel className="h-full p-6">
                  <span
                    aria-hidden="true"
                    className="flex size-9 items-center justify-center rounded-pill border border-border-strong text-sm font-medium"
                  >
                    {i + 1}
                  </span>
                  <h3 className="mt-5 text-lg font-semibold">{step.title}</h3>
                  <p className="mt-2 text-sm text-muted">{step.body}</p>
                </Panel>
              </TiltCard>
            </Reveal>
          </li>
        ))}
      </ol>
    </Section>
  );
}
