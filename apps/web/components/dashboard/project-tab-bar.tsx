"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "../ui/cn";
import { NavIcon } from "./nav-icon";
import { PROJECT_TABS, isTabActive, projectTabHref } from "./project-tabs";

/**
 * A project's sections as tabs. Links, so each tab is its own page; the active one
 * carries aria-current. Scrolls sideways when it doesn't fit (375 px).
 */
export function ProjectTabBar({ projectId }: { projectId: string }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Project sections" className="-mx-1 overflow-x-auto px-1 pb-1">
      <ul className="flex w-max min-w-full gap-1 rounded-panel border border-border bg-glass p-1 shadow-glass backdrop-blur-glass">
        {PROJECT_TABS.map((tab) => {
          const active = isTabActive(tab, projectId, pathname);
          return (
            <li key={tab.label}>
              <Link
                href={projectTabHref(projectId, tab)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center gap-2 whitespace-nowrap rounded-control px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted hover:bg-surface hover:text-foreground",
                )}
              >
                <NavIcon name={tab.icon} />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
