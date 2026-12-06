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
  "Copy the code below.",
  "Paste it into your website's HTML, just before the closing </body> tag.",
  "Reload your site. The chat button appears in the corner.",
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

      <ol className="flex flex-col gap-2" aria-label="Install steps">
        {STEPS.map((step, index) => (
          <li key={step} className="flex items-start gap-3 text-sm">
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-pill border border-border bg-surface text-xs font-semibold"
            >
              {index + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>

      <Panel className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium">Your script tag</h3>
          <div className="flex items-center gap-2">
            <SnippetCopyButton text={snippet} />
          </div>
        </div>
        {/* Rendered as a text child: React escapes it. */}
        <pre className="overflow-x-auto rounded-control border border-border bg-surface p-3 text-xs leading-relaxed">
          <code data-testid="install-snippet" className="font-mono break-all whitespace-pre-wrap">
            {snippet}
          </code>
        </pre>
        {isPreview ? (
          <p className="text-xs text-muted">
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
