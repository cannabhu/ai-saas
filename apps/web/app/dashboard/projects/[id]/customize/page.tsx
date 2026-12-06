import { notFound, unstable_rethrow } from "next/navigation";
import { projectIdParamsSchema } from "@askwell/shared";
import { CustomizeForm } from "../../../../../components/customize/customize-form";
import { ErrorState } from "../../../../../components/ui/error-state";
import { loadCustomize, type CustomizeData } from "./load";

type CustomizePageProps = { params: Promise<{ id: string }> };

/** Customize: the widget's look, with a live preview. The layout already 404s projects the owner doesn't own. */
export default async function CustomizePage({ params }: CustomizePageProps) {
  const parsed = projectIdParamsSchema.safeParse(await params);
  if (!parsed.success) notFound();

  let loaded: CustomizeData;
  try {
    loaded = await loadCustomize(parsed.data.id);
  } catch (error) {
    unstable_rethrow(error); // Next's own signals (dynamic rendering, redirects) pass through.
    console.error("Customize page: load failed", error);
    return (
      <ErrorState
        title="We couldn't load your widget settings"
        description="Please reload the page. If it keeps happening, try again in a few minutes."
      />
    );
  }

  return (
    <CustomizeForm
      projectId={parsed.data.id}
      initialConfig={loaded.config}
      canCustomize={loaded.canCustomize}
    />
  );
}
