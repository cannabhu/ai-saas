"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PLAN_LIMITS, type KnowledgeSource, type Plan } from "@askwell/shared";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { EmptyState } from "../ui/empty-state";
import { Panel } from "../ui/panel";
import { knowledgeApi } from "./api";
import { DeleteSourceDialog } from "./delete-source-dialog";
import {
  FAILED_HINT,
  TYPE_LABELS,
  isProcessing,
  knowledgeErrorMessage,
  statusLabel,
} from "./messages";
import { PasteTextDialog } from "./paste-text-dialog";
import { UploadFileDialog } from "./upload-file-dialog";
import { uploadKnowledgeFile } from "./upload";

/** How often the list reloads while a source is processing. */
export const POLL_INTERVAL_MS = 3_000;

type DialogState =
  | { kind: "none" }
  | { kind: "paste" }
  | { kind: "upload" }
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

function StatusBadge({ source }: { source: KnowledgeSource }) {
  const label = statusLabel(source.status);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-pill border px-2 py-0.5 text-xs font-medium",
        label === "Ready" && "border-border bg-surface",
        label === "Processing" && "border-border text-muted",
        label === "Failed" && "border-border-strong",
      )}
    >
      {label === "Processing" ? (
        <span
          aria-hidden="true"
          className="size-2.5 animate-spin rounded-pill border border-border-strong border-t-foreground"
        />
      ) : null}
      {label}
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
    <section className="flex flex-col gap-4" aria-labelledby="knowledge-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="knowledge-heading" className="text-lg font-semibold tracking-tight">
            Knowledge
          </h2>
          <p className="text-sm text-muted">
            {sources.length} of {limit} sources used
          </p>
        </div>
        {sources.length > 0 ? actions : null}
      </div>

      {sources.length === 0 ? (
        <EmptyState
          title="No knowledge yet"
          description="Paste text or upload a PDF, Markdown or TXT file. Your bot answers from what you add here."
          icon={BookIcon}
          action={actions}
        />
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Knowledge sources">
          {sources.map((source) => (
            <li key={source.id}>
              <Panel className="flex flex-wrap items-center gap-x-3 gap-y-2 p-4">
                <div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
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
                  <StatusBadge source={source} />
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
            </li>
          ))}
        </ul>
      )}

      {dialog.kind === "paste" ? <PasteTextDialog onSubmit={paste} onClose={close} /> : null}
      {dialog.kind === "upload" ? (
        <UploadFileDialog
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
