import { APP_NAME, DEFAULT_WIDGET_CONFIG, PLAN_LIMITS } from "@askwell/shared";
import { Panel } from "../ui";
import { Reveal } from "../motion";
import { Section } from "./section";

/**
 * A static picture of the widget: no inputs, no handlers, hidden from assistive tech
 * except for its label. The demo section shows it alone when the landing has no widget
 * key, and beside the "try it" note when the real widget runs (project.md §6.1).
 */
/** `withButton`: false beside the real widget, so the page never shows two chat buttons. */
function WidgetMock({ withButton = true }: { withButton?: boolean }) {
  return (
    <div
      role="img"
      aria-label={`Preview of the ${APP_NAME} chat widget answering a visitor question`}
      data-testid="widget-mock"
      className="relative mx-auto flex h-[30rem] w-full max-w-sm flex-col items-end justify-end gap-4 select-none"
    >
      <div
        aria-hidden="true"
        className="flex w-full flex-1 flex-col overflow-hidden rounded-panel border border-border bg-glass-strong shadow-elevated backdrop-blur-glass-strong"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <span className="text-sm font-semibold">{DEFAULT_WIDGET_CONFIG.headerText}</span>
          <span className="text-muted">×</span>
        </div>
        <div className="flex flex-1 flex-col gap-3 overflow-hidden p-4 text-sm">
          <p className="max-w-[85%] self-end rounded-panel rounded-br-sm bg-primary px-3 py-2 text-primary-foreground">
            Can I put the widget on more than one site?
          </p>
          <p className="max-w-[85%] self-start rounded-panel rounded-bl-sm bg-surface px-3 py-2">
            Yes. Each website is its own project with its own script tag. Free includes{" "}
            {PLAN_LIMITS.free.projects} project; Pro includes {PLAN_LIMITS.pro.projects}.
          </p>
        </div>
        <div className="border-t border-border p-3">
          <div className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-muted">
            Type your question…
          </div>
          <p className="mt-2 text-center text-[11px] text-muted">Powered by {APP_NAME}</p>
        </div>
      </div>
      {withButton ? (
        <span
          aria-hidden="true"
          className="inline-flex h-11 items-center gap-2 rounded-pill bg-primary px-4 text-sm font-medium text-primary-foreground shadow-elevated"
        >
          <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden="true">
            <path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5v6a2.5 2.5 0 0 1-2.5 2.5H9l-3.6 2.7A.75.75 0 0 1 4.2 16v-2.1A2.5 2.5 0 0 1 3 11.5v-6Z" />
          </svg>
          {DEFAULT_WIDGET_CONFIG.label}
        </span>
      ) : null}
    </div>
  );
}

/** Questions to try on the real widget; its knowledge is docs/landing-knowledge.md. */
export const SAMPLE_QUESTIONS = [
  "How much is Pro?",
  "How do I add it to my site?",
  "What files can I upload?",
] as const;

function TryIt() {
  return (
    <div data-testid="try-the-widget" className="flex flex-col gap-4">
      <p className="inline-flex items-center gap-2 self-start rounded-pill border border-border px-2.5 py-0.5 text-[11px] text-muted">
        <span aria-hidden="true" className="size-1.5 rounded-pill bg-accent" />
        Live
      </p>
      <h3 className="text-xl font-semibold tracking-tight sm:text-2xl">
        Try it: the chat button in the corner
      </h3>
      <p className="text-muted">
        That button is the real {APP_NAME} widget, answering from what we told it about {APP_NAME}.
        It&rsquo;s the same script tag you paste into your site.
      </p>
      <div>
        <p className="text-sm font-medium">Ask it, for example:</p>
        <ul className="mt-2 flex flex-col gap-2 text-sm">
          {SAMPLE_QUESTIONS.map((question) => (
            <li
              key={question}
              className="self-start rounded-panel rounded-bl-sm border border-border bg-surface px-3 py-2"
            >
              &ldquo;{question}&rdquo;
            </li>
          ))}
        </ul>
      </div>
      <p className="flex items-center gap-2 text-sm text-muted">
        Bottom right of this page
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="size-4 motion-safe:animate-bounce"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 6l8 8M14 7v7H7" />
        </svg>
      </p>
    </div>
  );
}

type LiveDemoProps = {
  /** True when the real widget runs on this page (LANDING_WIDGET_KEY is set). */
  live?: boolean;
};

export function LiveDemo({ live = false }: LiveDemoProps) {
  if (live) {
    return (
      <Section
        id="demo"
        eyebrow="Demo"
        title="What your visitors see"
        intro="A chat button in the corner of your site. Click it, ask a question, get an answer from your content."
      >
        <Reveal>
          <Panel className="grid items-center gap-10 overflow-hidden px-4 py-8 sm:px-10 sm:py-12 lg:grid-cols-2">
            <TryIt />
            <div className="relative">
              <p className="mb-4 inline-block rounded-pill border border-border px-2.5 py-0.5 text-[11px] text-muted">
                Preview
              </p>
              <WidgetMock withButton={false} />
            </div>
          </Panel>
        </Reveal>
      </Section>
    );
  }

  return (
    <Section
      id="demo"
      eyebrow="Demo"
      title="What your visitors see"
      intro="A chat button in the corner of your site. Click it, ask a question, get an answer from your content."
    >
      <Reveal>
        <Panel className="relative overflow-hidden px-4 py-8 sm:px-10 sm:py-12">
          <p className="mb-6 inline-block rounded-pill border border-border px-2.5 py-0.5 text-[11px] text-muted sm:absolute sm:top-4 sm:left-4 sm:mb-0">
            Preview
          </p>
          <WidgetMock />
        </Panel>
      </Reveal>
    </Section>
  );
}
