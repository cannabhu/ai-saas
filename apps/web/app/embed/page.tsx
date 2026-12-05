import type { Metadata } from "next";
import { APP_NAME, publicKeySchema, type WidgetConfig } from "@askwell/shared";
import { ChatPanel } from "../../components/embed/chat-panel";
import { parseParentOrigin } from "../../components/embed/parent-origin";
import { getWidgetConfigByKey } from "../../lib/widget/get-widget-config";

export const metadata: Metadata = {
  title: `Chat · ${APP_NAME}`,
  robots: { index: false, follow: false },
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** The plan-applied config, or null for an unknown key or a failed read (logged). */
async function loadConfig(key: string): Promise<WidgetConfig | null> {
  try {
    return await getWidgetConfigByKey(key);
  } catch (error) {
    console.error("[/embed] could not load the widget config", error);
    return null;
  }
}

function Unavailable() {
  return (
    <main className="flex h-dvh items-center justify-center p-6 text-center text-sm text-muted">
      This chat isn&apos;t available.
    </main>
  );
}

/** The chat panel, loaded by the widget loader in an iframe: `/embed?key=pk_…&origin=https://host`. */
export default async function EmbedPage({ searchParams }: PageProps<"/embed">) {
  const params = await searchParams;
  const key = publicKeySchema.safeParse(first(params.key));
  if (!key.success) return <Unavailable />;

  const config = await loadConfig(key.data);
  if (!config) return <Unavailable />;

  return (
    <main>
      <ChatPanel
        publicKey={key.data}
        parentOrigin={parseParentOrigin(first(params.origin))}
        config={config}
      />
    </main>
  );
}
