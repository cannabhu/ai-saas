import Link from "next/link";
import { Panel } from "../ui/panel";
import { buttonClasses } from "../ui/button";

export const BILLING_PATH = "/dashboard/billing";

/** Shown on Free, and when a save is refused with 402. */
export function UpgradePrompt({ refused = false }: { refused?: boolean }) {
  return (
    <Panel
      role={refused ? "alert" : undefined}
      className="flex flex-col gap-4 border-border-strong px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-primary text-primary-foreground"
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            className="size-4"
          >
            <rect x="3" y="7" width="10" height="7" rx="1.5" />
            <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
          </svg>
        </span>
        <div className="flex flex-col gap-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {refused ? "Customizing needs Pro" : "Customize your widget with Pro"}
          </p>
          <p className="text-sm text-muted">
            {refused
              ? "Your plan can't save these changes. Upgrade to Pro to use your own color, corner, label, animation, header and badge."
              : "Free widgets use the default look. Upgrade to Pro to change the color, corner, label, animation, header and badge."}
          </p>
        </div>
      </div>
      <Link href={BILLING_PATH} className={buttonClasses("primary", "md", "flex-none")}>
        Upgrade to Pro
      </Link>
    </Panel>
  );
}
