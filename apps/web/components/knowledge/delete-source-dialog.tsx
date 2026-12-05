"use client";

import { useState } from "react";
import { Dialog } from "../projects/dialog";
import { Button } from "../ui/button";
import { FormError } from "./form-error";

type DeleteSourceDialogProps = {
  sourceTitle: string;
  /** Returns an error message to show, or null on success. */
  onConfirm: () => Promise<string | null>;
  onClose: () => void;
};

/** A simple confirm: this deletes one knowledge source, not the project. */
export function DeleteSourceDialog({ sourceTitle, onConfirm, onClose }: DeleteSourceDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function confirm() {
    if (pending) return;
    setPending(true);
    setError(null);
    const message = await onConfirm();
    setPending(false);
    if (message) setError(message);
  }

  return (
    <Dialog
      title="Delete source"
      description={
        <>
          Your bot will stop using <strong className="text-foreground">{sourceTitle}</strong>. The
          rest of your knowledge stays. This can&apos;t be undone.
        </>
      }
      onClose={onClose}
    >
      <FormError message={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button onClick={confirm} disabled={pending}>
          {pending ? "Deleting…" : "Delete source"}
        </Button>
      </div>
    </Dialog>
  );
}
