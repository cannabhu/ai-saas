import { Panel } from "./panel";
import { cn } from "./cn";

type LoadingStateProps = {
  label?: string;
  className?: string;
};

/** Shown while a screen's data loads. */
export function LoadingState({ label = "Loading…", className }: LoadingStateProps) {
  return (
    <Panel
      role="status"
      aria-live="polite"
      className={cn("flex flex-col items-center gap-3 px-6 py-14 text-center", className)}
    >
      <span
        aria-hidden="true"
        className="size-6 animate-spin rounded-pill border-2 border-border-strong border-t-foreground"
      />
      <p className="text-sm text-muted">{label}</p>
    </Panel>
  );
}
