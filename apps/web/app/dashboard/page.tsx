import { Button } from "../../components/ui/button";
import { EmptyState } from "../../components/ui/empty-state";

export default function ProjectsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-muted">Each project is one chat widget for one website.</p>
        </div>
      </div>
      <EmptyState
        title="No projects yet"
        description="Create a project, add what your bot should know, and put it on your website."
        icon={
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
            className="size-5"
          >
            <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          </svg>
        }
        action={
          <Button disabled title="Coming soon">
            Create project
          </Button>
        }
      />
    </div>
  );
}
