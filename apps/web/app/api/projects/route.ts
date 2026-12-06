import { PLAN_LIMITS, createProjectInputSchema } from "@askwell/shared";
import type { CreateProjectResponse, ListProjectsResponse } from "@askwell/shared";
import { ensureAccount } from "../../../lib/accounts/ensure-account";
import { PRODUCT_EVENTS } from "../../../lib/posthog/events";
import { trackServerEvent } from "../../../lib/posthog/track";
import { errorResponse, parseWith, readJson, unexpectedError } from "../../../lib/projects/http";
import { PROJECT_COLUMNS, toProject } from "../../../lib/projects/project";
import { createOwnerClient, createServiceClient } from "../../../lib/supabase";

/** GET /api/projects: the signed-in owner's projects, oldest first. RLS scopes the read. */
export async function GET(): Promise<Response> {
  try {
    const owner = await createOwnerClient();
    const { data, error } = await owner
      .from("projects")
      .select(PROJECT_COLUMNS)
      .order("created_at", { ascending: true });
    if (error) throw error;
    const body: ListProjectsResponse = { projects: data.map(toProject) };
    return Response.json(body);
  } catch (error) {
    return unexpectedError(error, "GET /api/projects");
  }
}

/**
 * POST /api/projects: creates a project. The plan is read on the server; the
 * project limit is enforced inside `create_project`, under a lock on the account.
 */
export async function POST(request: Request): Promise<Response> {
  const json = await readJson(request);
  if (!json.ok) return json.response;
  const input = parseWith(createProjectInputSchema, json.data);
  if (!input.ok) return input.response;

  try {
    const account = await ensureAccount();
    const maxProjects = PLAN_LIMITS[account.plan].projects;

    // Service client: owners can't insert projects. The owner and the limit come
    // from the server (Clerk session + account plan), never from the request.
    const { data, error } = await createServiceClient().rpc("create_project", {
      p_owner_id: account.clerkUserId,
      p_name: input.data.name,
      p_max_projects: maxProjects,
    });
    if (error?.message === "plan_limit") {
      return errorResponse(
        "plan_limit",
        `Your ${account.plan === "free" ? "Free" : "Pro"} plan allows ${maxProjects} project${maxProjects === 1 ? "" : "s"}.`,
      );
    }
    if (error) throw error;

    const body: CreateProjectResponse = { project: toProject(data) };
    trackServerEvent(PRODUCT_EVENTS.projectCreated, () => ({
      distinctId: account.clerkUserId,
      properties: { projectId: body.project.id },
    }));
    return Response.json(body, { status: 201 });
  } catch (error) {
    return unexpectedError(error, "POST /api/projects");
  }
}
