import {
  KNOWLEDGE_FILE_TYPES,
  MAX_KNOWLEDGE_FILE_BYTES,
  PLAN_LIMITS,
  knowledgeFileTypeOf,
  type KnowledgeFileType,
  type KnowledgeSourceStatus,
  type KnowledgeSourceType,
  type Plan,
} from "@askwell/shared";
import type { ApiFailure } from "./api";

/** Shown for a `failed` source. There's no reason column, so it's always this hint. */
export const FAILED_HINT = "Couldn't read this file. Try a text-based PDF, Markdown or TXT.";

/** The status as the owner sees it: `uploading` is still on its way, so it reads as processing. */
export function statusLabel(status: KnowledgeSourceStatus): "Processing" | "Ready" | "Failed" {
  if (status === "ready") return "Ready";
  if (status === "failed") return "Failed";
  return "Processing";
}

/** True while the server is still working on a source. */
export const isProcessing = (status: KnowledgeSourceStatus) =>
  status === "processing" || status === "uploading";

export const TYPE_LABELS: Record<KnowledgeSourceType, string> = {
  text: "Pasted text",
  pdf: "PDF",
  md: "Markdown",
  txt: "Text file",
};

/** The plan's limit message. Numbers come from PLAN_LIMITS; the server enforces it. */
export function limitMessage(plan: Plan): string {
  const free = PLAN_LIMITS.free.knowledgeSources;
  const pro = PLAN_LIMITS.pro.knowledgeSources;
  return plan === "free"
    ? `Free includes ${free} sources. Upgrade to Pro for ${pro}.`
    : `Pro includes up to ${pro} sources per project. Delete one to add another.`;
}

/** The friendly message for a failed knowledge action. */
export function knowledgeErrorMessage(result: ApiFailure, plan: Plan): string {
  switch (result.code) {
    case "plan_limit":
      return limitMessage(plan);
    case "file_rejected":
      return result.message || FAILED_HINT;
    case "not_found":
      return "This no longer exists. Reload the page to see your knowledge.";
    case "unauthorized":
      return "Your session has ended. Sign in again to continue.";
    case "validation_failed":
      return "Check the title, text or file and try again.";
    default:
      return result.message || "Something went wrong. Please try again.";
  }
}

/** The `accept` attribute for the file picker. */
export const FILE_ACCEPT = Object.entries(KNOWLEDGE_FILE_TYPES)
  .flatMap(([ext, mime]) => [`.${ext}`, mime])
  .join(",");

/**
 * The browser-side check for fast feedback (the server checks again, and for real):
 * the file's type, or a message saying why it can't be uploaded.
 */
export function checkFileInBrowser(
  file: Pick<File, "name" | "size">,
): { ok: true; type: KnowledgeFileType } | { ok: false; message: string } {
  const type = knowledgeFileTypeOf(file.name);
  if (!type) return { ok: false, message: "Choose a PDF, Markdown (.md) or TXT file." };
  if (file.size <= 0) return { ok: false, message: "This file is empty." };
  if (file.size > MAX_KNOWLEDGE_FILE_BYTES) {
    return { ok: false, message: "This file is larger than 10 MB." };
  }
  return { ok: true, type };
}
