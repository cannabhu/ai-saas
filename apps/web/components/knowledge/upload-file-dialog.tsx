"use client";

import { useId, useState, type FormEvent } from "react";
import type { KnowledgeFileType } from "@askwell/shared";
import { Dialog } from "../projects/dialog";
import { Button } from "../ui/button";
import { FormError } from "./form-error";
import { FILE_ACCEPT, checkFileInBrowser } from "./messages";
import type { UploadProgress } from "./upload";

type UploadFileDialogProps = {
  /** Runs the upload, reporting progress. Returns an error message, or null on success. */
  onUpload: (
    file: File,
    type: KnowledgeFileType,
    onProgress: (progress: UploadProgress) => void,
  ) => Promise<string | null>;
  onClose: () => void;
};

function progressText({ step, fraction }: UploadProgress): string {
  if (step === "preparing") return "Preparing the upload…";
  if (step === "checking") return "Checking the file…";
  return `Uploading… ${Math.round((fraction ?? 0) * 100)}%`;
}

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Upload a PDF, Markdown or TXT file (≤ 10 MB, checked here first for fast feedback). */
export function UploadFileDialog({ onUpload, onClose }: UploadFileDialogProps) {
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [type, setType] = useState<KnowledgeFileType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const pending = progress !== null;

  function choose(chosen: File | undefined) {
    setError(null);
    setFile(chosen ?? null);
    setType(null);
    if (!chosen) return;
    const check = checkFileInBrowser(chosen);
    if (check.ok) setType(check.type);
    else setError(check.message);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file || !type || pending) return;
    setError(null);
    setProgress({ step: "preparing" });
    const message = await onUpload(file, type, setProgress);
    setProgress(null);
    if (message) setError(message);
  }

  return (
    <Dialog
      title="Upload file"
      description="PDF, Markdown or TXT, up to 10 MB. PDFs need real text, not scanned images."
      onClose={pending ? () => {} : onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium" htmlFor={inputId}>
          File
          <input
            id={inputId}
            type="file"
            accept={FILE_ACCEPT}
            disabled={pending}
            className="w-full min-w-0 rounded-control border border-border bg-glass px-3 py-2 text-sm font-normal file:mr-3 file:rounded-control file:border-0 file:bg-surface file:px-2 file:py-1 file:text-sm file:font-medium focus-visible:outline-2 focus-visible:outline-ring"
            onChange={(event) => choose(event.target.files?.[0])}
          />
        </label>
        {file && type ? (
          <p className="-mt-2 truncate text-xs text-muted" title={file.name}>
            {file.name} · {formatSize(file.size)}
          </p>
        ) : null}
        {progress ? (
          <div role="status" aria-live="polite" className="flex flex-col gap-1.5">
            <p className="text-sm">{progressText(progress)}</p>
            <div className="h-1.5 overflow-hidden rounded-pill bg-surface" aria-hidden="true">
              <div
                className="h-full rounded-pill bg-foreground transition-[width]"
                style={{
                  width:
                    progress.step === "preparing"
                      ? "5%"
                      : progress.step === "checking"
                        ? "100%"
                        : `${Math.max(5, Math.round((progress.fraction ?? 0) * 100))}%`,
                }}
              />
            </div>
          </div>
        ) : null}
        <FormError message={error} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={!type || pending}>
            {pending ? "Uploading…" : "Upload"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
