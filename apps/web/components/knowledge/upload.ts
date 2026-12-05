import type { KnowledgeFileType, KnowledgeSource } from "@askwell/shared";
import { NETWORK_MESSAGE, knowledgeApi, type ApiResult } from "./api";

export type UploadStep = "preparing" | "uploading" | "checking";

export type UploadProgress = { step: UploadStep; fraction?: number };

/**
 * The three steps of a file upload (§6.4): reserve and get a signed URL, PUT the
 * file straight to Storage, then finalize. If a later step fails, the reservation
 * is deleted so it doesn't hold a plan slot (a refused file is already gone).
 */
export async function uploadKnowledgeFile(
  projectId: string,
  file: File,
  type: KnowledgeFileType,
  onProgress: (progress: UploadProgress) => void,
): Promise<ApiResult<KnowledgeSource>> {
  onProgress({ step: "preparing" });
  const reserved = await knowledgeApi.uploadUrl(projectId, file.name, file.size);
  if (!reserved.ok) return reserved;
  const { source, upload } = reserved.data;

  onProgress({ step: "uploading", fraction: 0 });
  const stored = await knowledgeApi.putFile(upload.signedUrl, file, type, (fraction) =>
    onProgress({ step: "uploading", fraction }),
  );
  if (!stored) {
    await knowledgeApi.remove(source.id);
    return { ok: false, code: "internal", message: `The upload didn't finish. ${NETWORK_MESSAGE}` };
  }

  onProgress({ step: "checking" });
  const finalized = await knowledgeApi.finalize(projectId, source.id);
  if (!finalized.ok) {
    if (finalized.code !== "file_rejected") await knowledgeApi.remove(source.id);
    return finalized;
  }
  return { ok: true, data: finalized.data.source };
}
