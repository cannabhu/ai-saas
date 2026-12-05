import {
  KNOWLEDGE_FILE_TYPES,
  type ApiError,
  type CreateTextKnowledgeResponse,
  type CreateUploadUrlResponse,
  type DeleteKnowledgeResponse,
  type ErrorCode,
  type FinalizeKnowledgeResponse,
  type KnowledgeFileType,
} from "@askwell/shared";

/** A call to the Knowledge API: the body, or the error code and message from the server. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; code: ErrorCode; message: string };
export type ApiFailure = Extract<ApiResult<unknown>, { ok: false }>;

export const NETWORK_MESSAGE = "We couldn't reach the server. Check your connection and try again.";
const NETWORK_ERROR: ApiFailure = { ok: false, code: "internal", message: NETWORK_MESSAGE };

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

const projectPath = (projectId: string) =>
  `/api/projects/${encodeURIComponent(projectId)}/knowledge`;

/**
 * PUTs a file straight to its one-time signed Storage URL (§6.4 step 2). Uses XHR
 * for upload progress, which fetch can't report. Resolves true when Storage accepts it.
 */
export function putFile(
  signedUrl: string,
  file: Blob,
  type: KnowledgeFileType,
  onProgress?: (fraction: number) => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl);
    // The bucket only takes these types; the browser's own guess for .md is often empty.
    xhr.setRequestHeader("Content-Type", KNOWLEDGE_FILE_TYPES[type]);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.onabort = () => resolve(false);
    xhr.send(file);
  });
}

export const knowledgeApi = {
  paste: (projectId: string, title: string, content: string) =>
    call<CreateTextKnowledgeResponse>("POST", projectPath(projectId), { title, content }),
  uploadUrl: (projectId: string, fileName: string, fileSize: number) =>
    call<CreateUploadUrlResponse>("POST", `${projectPath(projectId)}/upload-url`, {
      fileName,
      fileSize,
    }),
  finalize: (projectId: string, sourceId: string) =>
    call<FinalizeKnowledgeResponse>("POST", `${projectPath(projectId)}/finalize`, { sourceId }),
  remove: (sourceId: string) =>
    call<DeleteKnowledgeResponse>("DELETE", `/api/knowledge/${encodeURIComponent(sourceId)}`),
  putFile,
};
