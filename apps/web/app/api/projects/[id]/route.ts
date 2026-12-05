import { projectIdParamsSchema, updateProjectInputSchema } from "@askwell/shared";
import type { DeleteProjectResponse, UpdateProjectResponse } from "@askwell/shared";
import { errorResponse, parseWith, readJson, unexpectedError } from "../../../../lib/projects/http";
import { PROJECT_COLUMNS, toProject } from "../../../../lib/projects/project";
import { createOwnerClient } from "../../../../lib/supabase";

interface Context {
  params: Promise<{ id: string }>;
}

const notFound = () => errorResponse("not_found", "Project not found.");

/** PATCH /api/projects/:id: renames the owner's project. RLS allows only `name`. */
export async function PATCH(request: Request, context: Context): Promise<Response> {
  const params = parseWith(projectIdParamsSchema, await context.params);
  if (!params.ok) return params.response;
  const json = await readJson(request);
  if (!json.ok) return json.response;
  const input = parseWith(updateProjectInputSchema, json.data);
  if (!input.ok) return input.response;

  try {
    const owner = await createOwnerClient();
    // Another owner's project matches no row under RLS, so it reads as not found.
    const { data, error } = await owner
      .from("projects")
      .update({ name: input.data.name })
      .eq("id", params.data.id)
      .select(PROJECT_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    if (!data) return notFound();

    const body: UpdateProjectResponse = { project: toProject(data) };
    return Response.json(body);
  } catch (error) {
    return unexpectedError(error, "PATCH /api/projects/:id");
  }
}

/** DELETE /api/projects/:id: deletes the owner's project; the database cascades the rest. */
export async function DELETE(_request: Request, context: Context): Promise<Response> {
  const params = parseWith(projectIdParamsSchema, await context.params);
  if (!params.ok) return params.response;

  try {
    const owner = await createOwnerClient();
    const { data, error } = await owner
      .from("projects")
      .delete()
      .eq("id", params.data.id)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return notFound();

    const body: DeleteProjectResponse = { id: data.id };
    return Response.json(body);
  } catch (error) {
    return unexpectedError(error, "DELETE /api/projects/:id");
  }
}
