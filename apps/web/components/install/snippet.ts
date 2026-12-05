/** The script tag an owner pastes into their site. Plain text: never rendered as HTML. */
export function widgetSnippet(appUrl: string, publicKey: string): string {
  return `<script src="${appUrl}/widget.js" data-key="${publicKey}" defer></script>`;
}
