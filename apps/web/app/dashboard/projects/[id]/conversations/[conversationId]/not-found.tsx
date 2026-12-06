"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { projectHref } from "../../../../../../components/dashboard/project-path";
import { buttonClasses } from "../../../../../../components/ui/button";
import { EmptyState } from "../../../../../../components/ui/empty-state";

/** A conversation that doesn't exist, belongs to someone else, or is in another project. */
export default function ConversationNotFound() {
  const params = useParams<{ id?: string }>();
  const href = params.id ? projectHref(params.id, "conversations") : "/dashboard";
  return (
    <EmptyState
      title="Conversation not found"
      description="It may belong to another project, or the link is wrong."
      action={
        <Link href={href} className={buttonClasses("secondary")}>
          Back to conversations
        </Link>
      }
    />
  );
}
