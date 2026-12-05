"use client";

import { useId, useState, type FormEvent } from "react";
import { MAX_KNOWLEDGE_TEXT_LENGTH, MAX_KNOWLEDGE_TITLE_LENGTH } from "@askwell/shared";
import { Dialog } from "../projects/dialog";
import { TextField } from "../projects/text-field";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";
import { FormError } from "./form-error";

type PasteTextDialogProps = {
  /** Returns an error message to show, or null on success. */
  onSubmit: (title: string, content: string) => Promise<string | null>;
  onClose: () => void;
};

const format = (n: number) => n.toLocaleString("en-US");

/** Paste text: a title and the text, with a character counter. */
export function PasteTextDialog({ onSubmit, onClose }: PasteTextDialogProps) {
  const titleId = useId();
  const textId = useId();
  const counterId = useId();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const tooLong = content.length > MAX_KNOWLEDGE_TEXT_LENGTH;
  const ready = title.trim() !== "" && content.trim() !== "" && !tooLong;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || pending) return;
    setPending(true);
    setError(null);
    const message = await onSubmit(title.trim(), content.trim());
    setPending(false);
    if (message) setError(message);
  }

  return (
    <Dialog
      title="Paste text"
      description="Add answers, policies or FAQs your bot should know."
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          id={titleId}
          label="Title"
          value={title}
          maxLength={MAX_KNOWLEDGE_TITLE_LENGTH}
          autoComplete="off"
          placeholder="e.g. Shipping and returns"
          onChange={(event) => setTitle(event.target.value)}
        />
        <label className="flex flex-col gap-1.5 text-sm font-medium" htmlFor={textId}>
          Text
          <textarea
            id={textId}
            value={content}
            rows={8}
            aria-describedby={counterId}
            aria-invalid={tooLong || undefined}
            placeholder="Paste or type the text here."
            className={cn(
              "min-h-40 w-full resize-y rounded-control border border-border bg-glass px-3 py-2 text-sm font-normal",
              "placeholder:text-muted focus-visible:outline-2 focus-visible:outline-ring",
            )}
            onChange={(event) => setContent(event.target.value)}
          />
        </label>
        <p
          id={counterId}
          className={cn("-mt-2 text-right text-xs", tooLong ? "font-medium" : "text-muted")}
        >
          {format(content.length)} / {format(MAX_KNOWLEDGE_TEXT_LENGTH)} characters
          {tooLong ? " (too long)" : ""}
        </p>
        <FormError message={error} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={!ready || pending}>
            {pending ? "Adding…" : "Add text"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
