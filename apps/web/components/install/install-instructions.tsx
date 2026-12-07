import { Reveal } from "../motion";
import { Panel } from "../ui/panel";
import { SnippetCopyButton } from "./snippet-copy-button";
import { widgetSnippet } from "./snippet";

type InstallInstructionsProps = {
  appUrl: string;
  publicKey: string;
  /** Show the note that protected previews need the Vercel bypass header. */
  isPreview: boolean;
};

const STEPS = [
  { title: "Copy", body: "Copy the code below." },
  {
    title: "Paste",
    body: "Paste it into your website's HTML, just before the closing </body> tag.",
  },
  { title: "Reload", body: "Reload your site. The chat button appears in the corner." },
];

/** The script tag for one project, a Copy button, and three short steps. */
export function InstallInstructions({ appUrl, publicKey, isPreview }: InstallInstructionsProps) {
  const snippet = widgetSnippet(appUrl, publicKey);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Install</h2>
        <p className="text-sm text-muted">Add the chat widget to your website in three steps.</p>
      </div>

      <ol className="grid gap-3 sm:grid-cols-3" aria-label="Install steps">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <Reveal delay={index * 60} className="h-full">
              <Panel className="flex h-full items-start gap-3 p-4 text-sm">
                <span
                  aria-hidden="true"
                  className="flex size-7 shrink-0 items-center justify-center rounded-pill bg-primary text-xs font-semibold text-primary-foreground"
                >
                  {index + 1}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-medium">{step.title}</span>
                  <span className="text-muted">{step.body}</span>
                </span>
              </Panel>
            </Reveal>
          </li>
        ))}
      </ol>

      <Panel className="flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="flex gap-1">
              <span className="size-2.5 rounded-pill bg-border-strong" />
              <span className="size-2.5 rounded-pill bg-border-strong" />
              <span className="size-2.5 rounded-pill bg-border-strong" />
            </span>
            <h3 className="text-sm font-medium">Your script tag</h3>
            <span className="hidden font-mono text-xs text-muted sm:inline">index.html</span>
          </div>
          <SnippetCopyButton text={snippet} />
        </div>
        {/* Rendered as a text child: React escapes it. */}
        <pre className="overflow-x-auto bg-surface p-4 text-xs leading-relaxed sm:text-sm">
          <code data-testid="install-snippet" className="font-mono break-all whitespace-pre-wrap">
            {snippet}
          </code>
        </pre>
        {isPreview ? (
          <p className="border-t border-border px-4 py-3 text-xs text-muted">
            This is a preview deployment. Previews are password-protected, so this script only works
            in a browser that adds the <code>x-vercel-protection-bypass</code> header to its
            requests (for example a test browser or a header extension). Production isn&apos;t
            affected.
          </p>
        ) : null}
      </Panel>
    </div>
  );
}
