import type { ReactNode } from "react";
import { Panel } from "./panel";
import { cn } from "./cn";

type EmptyStateProps = {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  /** A call to action, usually a Button. */
  action?: ReactNode;
  className?: string;
};

/** Shown when a screen has nothing to list yet. */
export function EmptyState({ title, description, icon, action, className }: EmptyStateProps) {
  return (
    <Panel
      as="section"
      aria-label={title}
      className={cn("flex flex-col items-center gap-3 px-6 py-14 text-center", className)}
    >
      {icon ? (
        <div className="mb-1 flex size-12 items-center justify-center rounded-pill border border-border bg-surface text-muted">
          {icon}
        </div>
      ) : null}
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {description ? <p className="max-w-sm text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </Panel>
  );
}
