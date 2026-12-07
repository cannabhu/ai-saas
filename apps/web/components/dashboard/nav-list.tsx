"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "../ui/cn";
import { NavIcon } from "./nav-icon";
import { NAV_ITEMS, isActive } from "./nav-items";

const itemBase = "flex h-10 items-center gap-3 rounded-control px-3 text-sm";

/** The dashboard's account-level sections: Projects and Billing. */
export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <ul className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        const active = isActive(item, pathname);
        return (
          <li key={item.label}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                itemBase,
                "relative font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                // A short bar on the left edge grows in on hover (transform only, motion-safe).
                "before:absolute before:top-1/2 before:left-1 before:h-4 before:w-0.5 before:-translate-y-1/2 before:scale-y-0 before:rounded-pill before:bg-foreground before:opacity-0 motion-safe:before:transition-[transform,opacity] motion-safe:before:duration-200",
                active
                  ? "bg-primary text-primary-foreground shadow-glass"
                  : "text-foreground hover:bg-surface-hover hover:before:scale-y-100 hover:before:opacity-60",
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
