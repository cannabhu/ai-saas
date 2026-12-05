import Link from "next/link";
import { buttonClasses } from "../../../components/ui/button";
import { EmptyState } from "../../../components/ui/empty-state";

/** Shown for a project that doesn't exist or belongs to someone else (the two look the same). */
export default function ProjectNotFound() {
  return (
    <EmptyState
      title="Project not found"
      description="It may have been deleted, or the link is wrong."
      action={
        <Link href="/dashboard" className={buttonClasses("secondary")}>
          Back to projects
        </Link>
      }
    />
  );
}
