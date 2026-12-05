"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "../ui/cn";
import { NavIcon } from "./nav-icon";
import { NAV_ITEMS, isActive, navHref } from "./nav-items";

const itemBase = "flex h-10 items-center gap-3 rounded-control px-3 text-sm";

/**
 * The dashboard navigation. Built sections are links; the rest are disabled with a "Soon" tag.
 * Per-project links point at the project in the URL, or /dashboard when none is selected.
 */
export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <ul className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        const href = navHref(item, pathname);
        if (!href) {
          return (
            <li key={item.label}>
              <span aria-disabled="true" className={cn(itemBase, "cursor-not-allowed text-muted")}>
                <NavIcon name={item.icon} />
                <span className="flex-1">{item.label}</span>
                <span className="rounded-pill border border-border px-2 py-0.5 text-[11px] font-medium leading-none">
                  Soon
                </span>
              </span>
            </li>
          );
        }

        const active = isActive(item, pathname);
        return (
          <li key={item.label}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                itemBase,
                "font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                active
                  ? "bg-primary text-primary-foreground shadow-glass"
                  : "text-foreground hover:bg-surface",
              )}
            >
              <NavIcon name={item.icon} />
              <span className="flex-1">{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
