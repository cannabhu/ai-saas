"use client";

import { useId, useState, type FormEvent } from "react";
import type { KnowledgeFileType } from "@askwell/shared";
import { Dialog } from "../projects/dialog";
import { Button } from "../ui/button";
import { FileDropzone } from "./file-dropzone";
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
  /** A file dropped on the page before the dialog opened: it starts chosen (and checked). */
  initialFile?: File;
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
export function UploadFileDialog({ onUpload, onClose, initialFile }: UploadFileDialogProps) {
  const inputId = useId();
  const initialCheck = initialFile ? checkFileInBrowser(initialFile) : null;
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [type, setType] = useState<KnowledgeFileType | null>(
    initialCheck?.ok ? initialCheck.type : null,
  );
  const [error, setError] = useState<string | null>(
    initialCheck && !initialCheck.ok ? initialCheck.message : null,
  );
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
        <div className="flex flex-col gap-1.5">
          <label htmlFor={inputId} className="text-sm font-medium">
            File
          </label>
          <FileDropzone
            inputId={inputId}
            disabled={pending}
            onFile={choose}
            chosen={
              file && type ? (
                <span className="block truncate font-medium" title={file.name}>
                  {file.name} · {formatSize(file.size)}
                </span>
              ) : null
            }
          />
          <input
            id={inputId}
            type="file"
            accept={FILE_ACCEPT}
            disabled={pending}
            className="sr-only"
            onChange={(event) => choose(event.target.files?.[0])}
          />
        </div>
        {progress ? (
          <div role="status" aria-live="polite" className="flex flex-col gap-1.5">
            <p className="text-sm">{progressText(progress)}</p>
            <div className="h-1.5 overflow-hidden rounded-pill bg-surface" aria-hidden="true">
              <div
                className="h-full rounded-pill bg-foreground motion-safe:transition-[width]"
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
