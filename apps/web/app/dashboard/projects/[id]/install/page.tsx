import { notFound, unstable_rethrow } from "next/navigation";
import { projectIdParamsSchema } from "@askwell/shared";
import { InstallInstructions } from "../../../../../components/install/install-instructions";
import { ErrorState } from "../../../../../components/ui/error-state";
import { getAppUrl, isPreviewDeployment } from "../../../../../lib/app-url";
import { getOwnedProject } from "../../../../../lib/projects/get-owned-project";

type InstallPageProps = { params: Promise<{ id: string }> };

/** Install: the script tag for this project. The layout already 404s projects the owner doesn't own. */
export default async function InstallPage({ params }: InstallPageProps) {
  const parsed = projectIdParamsSchema.safeParse(await params);
  if (!parsed.success) notFound();

  let loaded: { publicKey: string; appUrl: string } | null;
  try {
    const [project, appUrl] = await Promise.all([getOwnedProject(parsed.data.id), getAppUrl()]);
    loaded = project ? { publicKey: project.publicKey, appUrl } : null;
  } catch (error) {
    unstable_rethrow(error); // Next's dynamic-rendering signal passes through.
    console.error("Install page: load failed", error);
    return (
      <ErrorState
        title="We couldn't load the install code"
        description="Please reload the page. If it keeps happening, try again in a few minutes."
      />
    );
  }
  if (!loaded) notFound();

  return (
    <InstallInstructions
      appUrl={loaded.appUrl}
      publicKey={loaded.publicKey}
      isPreview={isPreviewDeployment()}
    />
  );
}
