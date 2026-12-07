"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PLAN_LIMITS, type KnowledgeSource, type Plan } from "@askwell/shared";
import { Reveal } from "../motion";
import { Button } from "../ui/button";
import { EmptyState } from "../ui/empty-state";
import { Panel } from "../ui/panel";
import { knowledgeApi } from "./api";
import { DeleteSourceDialog } from "./delete-source-dialog";
import { useFileDrop } from "./file-dropzone";
import { FAILED_HINT, TYPE_LABELS, isProcessing, knowledgeErrorMessage } from "./messages";
import { PasteTextDialog } from "./paste-text-dialog";
import { StatusChip } from "./status-chip";
import { UploadFileDialog } from "./upload-file-dialog";
import { uploadKnowledgeFile } from "./upload";

/** How often the list reloads while a source is processing. */
export const POLL_INTERVAL_MS = 3_000;

type DialogState =
  | { kind: "none" }
  | { kind: "paste" }
  | { kind: "upload"; file?: File }
  | { kind: "delete"; source: KnowledgeSource };

type KnowledgeManagerProps = {
  projectId: string;
  /** Newest first, read on the server through the owner client. */
  sources: KnowledgeSource[];
  plan: Plan;
};

const BookIcon = (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="size-5"
  >
    <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
    <path d="M4 21V5M8 7h7" />
  </svg>
);

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

/** A small type glyph for each source: a page for files, lines for pasted text. */
function TypeIcon({ type }: { type: KnowledgeSource["type"] }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-control border border-border bg-surface text-[0.625rem] font-semibold tracking-wide text-muted uppercase"
    >
      {type === "text" ? (
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          className="size-4"
        >
          <path d="M4 5h12M4 10h12M4 15h7" />
        </svg>
      ) : (
        type
      )}
    </span>
  );
}

/**
 * The Knowledge page: list sources with their status, paste text, upload a file,
 * delete a source. While any source is processing, the list reloads every few
 * seconds (router.refresh re-reads it on the server) and stops once none are.
 */
export function KnowledgeManager({ projectId, sources, plan }: KnowledgeManagerProps) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogState>({ kind: "none" });
  const close = () => setDialog({ kind: "none" });
  const limit = PLAN_LIMITS[plan].knowledgeSources;
  const anyProcessing = sources.some((source) => isProcessing(source.status));
  const atLimit = sources.length >= limit;
  // Drop a file anywhere on the page: the upload dialog opens with it chosen.
  const pageDrop = useFileDrop(
    (file) => setDialog({ kind: "upload", file }),
    dialog.kind !== "none" || atLimit,
  );

  useEffect(() => {
    if (!anyProcessing) return;
    const timer = setInterval(() => router.refresh(), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [anyProcessing, router]);

  function done() {
    close();
    router.refresh();
  }

  async function paste(title: string, content: string) {
    const result = await knowledgeApi.paste(projectId, title, content);
    if (!result.ok) return knowledgeErrorMessage(result, plan);
    done();
    return null;
  }

  async function remove(source: KnowledgeSource) {
    const result = await knowledgeApi.remove(source.id);
    if (!result.ok && result.code !== "not_found") return knowledgeErrorMessage(result, plan);
    done();
    return null;
  }

  const actions = (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setDialog({ kind: "paste" })}>Paste text</Button>
      <Button variant="secondary" onClick={() => setDialog({ kind: "upload" })}>
        Upload file
      </Button>
    </div>
  );

  return (
    <section
      className="relative flex flex-col gap-4"
      aria-labelledby="knowledge-heading"
      {...pageDrop.handlers}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="knowledge-heading" className="text-lg font-semibold tracking-tight">
            Knowledge
          </h2>
          <p className="text-sm text-muted">
            {sources.length} of {limit} sources used
            {atLimit ? " · limit reached" : ""}
          </p>
        </div>
        {sources.length > 0 ? actions : null}
      </div>

      {sources.length === 0 ? (
        <EmptyState
          title="No knowledge yet"
          description="Paste text, upload a PDF, Markdown or TXT file, or drag one onto this page. Your bot answers from what you add here."
          icon={BookIcon}
          action={actions}
        />
      ) : (
        <>
          {atLimit ? null : (
            <button
              type="button"
              onClick={() => setDialog({ kind: "upload" })}
              className="flex items-center justify-center gap-2 rounded-panel border border-dashed border-border-strong bg-surface px-4 py-4 text-sm text-muted transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span aria-hidden="true" className="text-base leading-none">
                ↑
              </span>
              <span className="pointer-coarse:hidden">
                Drag a PDF, Markdown or TXT file onto this page, or click to upload
              </span>
              <span className="hidden pointer-coarse:inline">
                Tap to upload a PDF, Markdown or TXT file
              </span>
            </button>
          )}
          <ul className="flex flex-col gap-2" aria-label="Knowledge sources">
            {sources.map((source, index) => (
              <li key={source.id}>
                <Reveal delay={Math.min(index, 6) * 40}>
                  <Panel className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4 transition-colors hover:bg-surface-hover">
                    <TypeIcon type={source.type} />
                    <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
                      <p className="truncate text-sm font-medium" title={source.title}>
                        {source.title}
                      </p>
                      <p className="text-xs text-muted">
                        {TYPE_LABELS[source.type]} · Added{" "}
                        {dateFormat.format(new Date(source.createdAt))}
                      </p>
                      {source.status === "failed" ? <p className="text-xs">{FAILED_HINT}</p> : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusChip status={source.status} />
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${source.title}`}
                        onClick={() => setDialog({ kind: "delete", source })}
                      >
                        Delete
                      </Button>
                    </div>
                  </Panel>
                </Reveal>
              </li>
            ))}
          </ul>
        </>
      )}

      {pageDrop.dragging ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-2 z-10 flex items-center justify-center rounded-panel border-2 border-dashed border-foreground bg-glass-strong backdrop-blur-glass"
        >
          <p className="text-sm font-medium">Drop to upload</p>
        </div>
      ) : null}

      {dialog.kind === "paste" ? <PasteTextDialog onSubmit={paste} onClose={close} /> : null}
      {dialog.kind === "upload" ? (
        <UploadFileDialog
          initialFile={dialog.file}
          onUpload={async (file, type, onProgress) => {
            const result = await uploadKnowledgeFile(projectId, file, type, onProgress);
            if (!result.ok) return knowledgeErrorMessage(result, plan);
            done();
            return null;
          }}
          onClose={close}
        />
      ) : null}
      {dialog.kind === "delete" ? (
        <DeleteSourceDialog
          sourceTitle={dialog.source.title}
          onConfirm={() => remove(dialog.source)}
          onClose={close}
        />
      ) : null}
    </section>
  );
}
