"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "../ui/button";
import { Dialog } from "./dialog";
import { TextField } from "./text-field";

type ProjectFormDialogProps = {
  title: string;
  description?: string;
  submitLabel: string;
  initialName?: string;
  /** Returns an error message to show, or null on success. */
  onSubmit: (name: string) => Promise<string | null>;
  onClose: () => void;
};

/** Create or rename: one name field. Errors from the server show inside the dialog. */
export function ProjectFormDialog({
  title,
  description,
  submitLabel,
  initialName = "",
  onSubmit,
  onClose,
}: ProjectFormDialogProps) {
  const fieldId = useId();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const trimmed = name.trim();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!trimmed || pending) return;
    setPending(true);
    setError(null);
    const message = await onSubmit(trimmed);
    setPending(false);
    if (message) setError(message);
  }

  return (
    <Dialog title={title} description={description} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          id={fieldId}
          label="Project name"
          value={name}
          maxLength={100}
          autoComplete="off"
          placeholder="e.g. Acme help center"
          onChange={(event) => setName(event.target.value)}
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
          <Button type="submit" disabled={!trimmed || pending}>
            {pending ? "Saving…" : submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
