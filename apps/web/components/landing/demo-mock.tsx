import { APP_NAME, DEFAULT_WIDGET_CONFIG, PLAN_LIMITS } from "@askwell/shared";
import { Panel } from "../ui";
import { Reveal } from "../motion";
import { Section } from "./section";

/**
 * PHASE 6: replace <WidgetMock /> with the real widget (a project about the app
 * itself, per project.md §6.1). Everything inside is a static picture: no
 * inputs, no handlers, hidden from assistive tech except for its label.
 */
function WidgetMock() {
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
      <span
        aria-hidden="true"
        className="inline-flex h-11 items-center gap-2 rounded-pill bg-primary px-4 text-sm font-medium text-primary-foreground shadow-elevated"
      >
        <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden="true">
          <path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5v6a2.5 2.5 0 0 1-2.5 2.5H9l-3.6 2.7A.75.75 0 0 1 4.2 16v-2.1A2.5 2.5 0 0 1 3 11.5v-6Z" />
        </svg>
        {DEFAULT_WIDGET_CONFIG.label}
      </span>
    </div>
  );
}

export function LiveDemo() {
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
