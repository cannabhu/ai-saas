import Link from "next/link";
import { NAV_ITEMS, navHref } from "../../../../components/dashboard/nav-items";
import { NavIcon } from "../../../../components/dashboard/nav-icon";
import { projectHref } from "../../../../components/dashboard/project-path";
import { Panel } from "../../../../components/ui/panel";

type ProjectPageProps = { params: Promise<{ id: string }> };

/** A project's home: its sections. Each section's own page arrives with its task. */
export default async function ProjectPage({ params }: ProjectPageProps) {
  const { id } = await params;
  const sections = NAV_ITEMS.filter((item) => item.scope === "project");

  return (
    <ul className="grid gap-3 sm:grid-cols-2" aria-label="Project sections">
      {sections.map((item) => {
        const href = navHref(item, projectHref(id));
        return (
          <li key={item.label}>
            <Panel className="flex h-full items-center gap-3 p-4">
              <NavIcon name={item.icon} />
              <span className="flex-1 text-sm font-medium">{item.label}</span>
              {href ? (
                <Link
                  href={href}
                  className="rounded-control px-2 py-1 text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                >
                  Open
                </Link>
              ) : (
                <span className="rounded-pill border border-border px-2 py-0.5 text-[11px] font-medium leading-none text-muted">
                  Soon
                </span>
              )}
            </Panel>
          </li>
        );
      })}
    </ul>
  );
}
