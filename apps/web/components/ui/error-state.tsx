import type { ReactNode } from "react";
import { Panel } from "./panel";
import { Button } from "./button";
import { cn } from "./cn";

type ErrorStateProps = {
  title?: string;
  description?: ReactNode;
  /** Shows a "Try again" button when given. */
  onRetry?: () => void;
  className?: string;
};

/** Shown when a screen fails to load. Never shows raw error details. */
export function ErrorState({
  title = "Something went wrong",
  description = "Please try again. If it keeps happening, reload the page.",
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <Panel
      role="alert"
      className={cn("flex flex-col items-center gap-3 px-6 py-14 text-center", className)}
    >
      <div
        aria-hidden="true"
        className="mb-1 flex size-12 items-center justify-center rounded-pill border border-border-strong text-lg font-semibold"
      >
        !
      </div>
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <p className="max-w-sm text-sm text-muted">{description}</p>
      {onRetry ? (
        <Button variant="secondary" className="mt-2" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </Panel>
  );
}
