import Link from "next/link";
import { Panel } from "../ui/panel";
import { buttonClasses } from "../ui/button";

export const BILLING_PATH = "/dashboard/billing";

/** Shown on Free, and when a save is refused with 402. */
export function UpgradePrompt({ refused = false }: { refused?: boolean }) {
  return (
    <Panel
      role={refused ? "alert" : undefined}
      className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold">
          {refused ? "Customizing needs Pro" : "Customize your widget with Pro"}
        </p>
        <p className="text-sm text-muted">
          {refused
            ? "Your plan can't save these changes. Upgrade to Pro to use your own color, corner, label, animation, header and badge."
            : "Free widgets use the default look. Upgrade to Pro to change the color, corner, label, animation, header and badge."}
        </p>
      </div>
      <Link href={BILLING_PATH} className={buttonClasses("primary", "md", "flex-none")}>
        Upgrade to Pro
      </Link>
    </Panel>
  );
}
