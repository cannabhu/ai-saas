import type {
  ApiError,
  CreateProjectResponse,
  DeleteProjectResponse,
  ErrorCode,
  ListProjectsResponse,
  UpdateProjectResponse,
} from "@askwell/shared";

/** A call to the Projects API: the body, or the error code and message from the server. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; code: ErrorCode; message: string };

const NETWORK_ERROR = {
  ok: false,
  code: "internal",
  message: "We couldn't reach the server. Check your connection and try again.",
} as const;

async function call<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    return NETWORK_ERROR;
  }
  const json: unknown = await response.json().catch(() => null);
  if (response.ok) return { ok: true, data: json as T };
  const error = (json as Partial<ApiError> | null)?.error;
  return error?.code
    ? { ok: false, code: error.code, message: error.message }
    : { ok: false, code: "internal", message: "Something went wrong. Please try again." };
}

export const projectsApi = {
  list: () => call<ListProjectsResponse>("GET", "/api/projects"),
  create: (name: string) => call<CreateProjectResponse>("POST", "/api/projects", { name }),
  rename: (id: string, name: string) =>
    call<UpdateProjectResponse>("PATCH", `/api/projects/${encodeURIComponent(id)}`, { name }),
  remove: (id: string) =>
    call<DeleteProjectResponse>("DELETE", `/api/projects/${encodeURIComponent(id)}`),
};

/** Fired on window after a project is created, renamed or deleted, so the switcher reloads. */
export const PROJECTS_CHANGED_EVENT = "askwell:projects-changed";

export function notifyProjectsChanged(): void {
  window.dispatchEvent(new Event(PROJECTS_CHANGED_EVENT));
}
