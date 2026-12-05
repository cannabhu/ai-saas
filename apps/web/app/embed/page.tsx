import type { Metadata } from "next";
import { APP_NAME, DEFAULT_WIDGET_CONFIG, publicKeySchema } from "@askwell/shared";
import { ChatPanel } from "../../components/embed/chat-panel";
import { parseParentOrigin } from "../../components/embed/parent-origin";

export const metadata: Metadata = {
  title: `Chat · ${APP_NAME}`,
  robots: { index: false, follow: false },
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** The chat panel, loaded by the widget loader in an iframe: `/embed?key=pk_…&origin=https://host`. */
export default async function EmbedPage({ searchParams }: PageProps<"/embed">) {
  const params = await searchParams;
  const key = publicKeySchema.safeParse(first(params.key));
  const parentOrigin = parseParentOrigin(first(params.origin));

  if (!key.success) {
    return (
      <main className="flex h-dvh items-center justify-center p-6 text-center text-sm text-muted">
        This chat isn&apos;t available.
      </main>
    );
  }

  // PHASE 2: the default look with the badge. P2P-T08 passes the project's real config.
  return (
    <main>
      <ChatPanel
        publicKey={key.data}
        parentOrigin={parentOrigin}
        config={{ ...DEFAULT_WIDGET_CONFIG, showBadge: true }}
      />
    </main>
  );
}
