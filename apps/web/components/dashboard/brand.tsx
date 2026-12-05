import Link from "next/link";
import { APP_NAME } from "@askwell/shared";

/** The app name, linking to the dashboard home. */
export function Brand() {
  return (
    <Link
      href="/dashboard"
      className="flex items-center gap-2 rounded-control text-base font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span
        aria-hidden="true"
        className="flex size-7 items-center justify-center rounded-control bg-primary text-sm text-primary-foreground"
      >
        {APP_NAME.charAt(0)}
      </span>
      {APP_NAME}
    </Link>
  );
}
