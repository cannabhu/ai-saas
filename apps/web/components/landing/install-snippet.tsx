import { PUBLIC_KEY_PREFIX } from "@askwell/shared";
import { Panel } from "../ui";
import { Reveal } from "../motion";
import { Section } from "./section";

/** A sample install tag. The real one, with the project's key, is on the dashboard's Install page. */
export function sampleSnippet(origin: string): string {
  return `<script src="${origin}/widget.js" data-key="${PUBLIC_KEY_PREFIX}your_project_key" async></script>`;
}

export function InstallSnippet({ origin }: { origin: string }) {
  return (
    <Section
      id="install"
      eyebrow="Install"
      title="One line of code"
      intro="Paste it before the closing </body> tag. Works with any site: HTML, WordPress, Webflow, Shopify, React."
    >
      <Reveal>
        <Panel className="mx-auto max-w-3xl overflow-hidden">
          <div className="flex items-center gap-1.5 border-b border-border px-4 py-3">
            <span aria-hidden="true" className="size-2.5 rounded-pill bg-border-strong" />
            <span aria-hidden="true" className="size-2.5 rounded-pill bg-border-strong" />
            <span aria-hidden="true" className="size-2.5 rounded-pill bg-border-strong" />
            <span className="ml-2 text-xs text-muted">index.html</span>
          </div>
          <pre className="p-4 break-all whitespace-pre-wrap text-xs leading-relaxed sm:p-6 sm:text-sm">
            <code>{sampleSnippet(origin)}</code>
          </pre>
        </Panel>
      </Reveal>
    </Section>
  );
}
