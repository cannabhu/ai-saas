import { notFound, unstable_rethrow } from "next/navigation";
import { projectIdParamsSchema, type KnowledgeSource, type Plan } from "@askwell/shared";
import { KnowledgeManager } from "../../../../../components/knowledge/knowledge-manager";
import { ErrorState } from "../../../../../components/ui/error-state";
import { ensureAccount } from "../../../../../lib/accounts/ensure-account";
import { SOURCE_COLUMNS, toKnowledgeSource } from "../../../../../lib/knowledge/source";
import { createOwnerClient } from "../../../../../lib/supabase";

type KnowledgePageProps = { params: Promise<{ id: string }> };

type Loaded = { ok: true; sources: KnowledgeSource[]; plan: Plan } | { ok: false };

/** The project's sources (owner client: RLS scopes the read) and the owner's plan. */
async function load(projectId: string): Promise<Loaded> {
  try {
    const [account, owner] = await Promise.all([ensureAccount(), createOwnerClient()]);
    const { data, error } = await owner
      .from("knowledge_sources")
      .select(SOURCE_COLUMNS)
      .eq("project_id", projectId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return { ok: true, sources: data.map(toKnowledgeSource), plan: account.plan };
  } catch (error) {
    unstable_rethrow(error); // Next's own signals (dynamic rendering, redirects) must pass through.
    console.error("Knowledge page: load failed", error);
    return { ok: false };
  }
}

/** Knowledge: what the bot answers from. The layout already 404s projects the owner doesn't own. */
export default async function KnowledgePage({ params }: KnowledgePageProps) {
  const parsed = projectIdParamsSchema.safeParse(await params);
  if (!parsed.success) notFound();

  const loaded = await load(parsed.data.id);
  if (!loaded.ok) {
    return (
      <ErrorState
        title="We couldn't load your knowledge"
        description="Please reload the page. If it keeps happening, try again in a few minutes."
      />
    );
  }
  return (
    <KnowledgeManager projectId={parsed.data.id} sources={loaded.sources} plan={loaded.plan} />
  );
}
