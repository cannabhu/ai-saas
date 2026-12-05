"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "../ui/button";
import { Dialog } from "./dialog";
import { TextField } from "./text-field";

type DeleteProjectDialogProps = {
  projectName: string;
  /** Returns an error message to show, or null on success. */
  onConfirm: () => Promise<string | null>;
  onClose: () => void;
};

/**
 * Delete confirmation (product owner decision): says what is deleted, and enables
 * Delete only once the owner types the project's exact name.
 */
export function DeleteProjectDialog({ projectName, onConfirm, onClose }: DeleteProjectDialogProps) {
  const fieldId = useId();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const matches = typed === projectName;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!matches || pending) return;
    setPending(true);
    setError(null);
    const message = await onConfirm();
    setPending(false);
    if (message) setError(message);
  }

  return (
    <Dialog
      title="Delete project"
      description={
        <>
          This permanently deletes <strong className="text-foreground">{projectName}</strong>: its
          widget, its knowledge and all its conversations. The widget stops working on your site.
          This can&apos;t be undone.
        </>
      }
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          id={fieldId}
          label={`Type "${projectName}" to confirm`}
          value={typed}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setTyped(event.target.value)}
        />
        {error ? (
          <p
            role="alert"
            className="rounded-control border border-border-strong bg-surface px-3 py-2 text-sm"
          >
            {error}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={!matches || pending}>
            {pending ? "Deleting…" : "Delete project"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
