import { z } from "zod";
import type { WidgetConfig } from "../widget-config";
import { widgetConfigSchema } from "../widget-config";
import type { IsoDateTime } from "./common";

export const MAX_PROJECT_NAME_LENGTH = 100;

/** A project as the owner sees it. */
export interface Project {
  id: string;
  name: string;
  publicKey: string;
  messagesUsed: number;
  periodStart: IsoDateTime;
  createdAt: IsoDateTime;
}

const projectNameSchema = z.string().trim().min(1).max(MAX_PROJECT_NAME_LENGTH);

// GET /api/projects
export interface ListProjectsResponse {
  projects: Project[];
}

// POST /api/projects
export const createProjectInputSchema = z.strictObject({ name: projectNameSchema });
export type CreateProjectInput = z.infer<typeof createProjectInputSchema>;
export interface CreateProjectResponse {
  project: Project;
}

// PATCH /api/projects/:id (params: projectIdParamsSchema). Rename only.
export const updateProjectInputSchema = z.strictObject({ name: projectNameSchema });
export type UpdateProjectInput = z.infer<typeof updateProjectInputSchema>;
export interface UpdateProjectResponse {
  project: Project;
}

// DELETE /api/projects/:id (params: projectIdParamsSchema)
export interface DeleteProjectResponse {
  id: string;
}

// PATCH /api/projects/:id/config (params: projectIdParamsSchema). Pro only (402 on Free).
export const updateWidgetConfigInputSchema = widgetConfigSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Change at least one setting");
export type UpdateWidgetConfigInput = z.infer<typeof updateWidgetConfigInputSchema>;
export interface UpdateWidgetConfigResponse {
  config: WidgetConfig;
}
