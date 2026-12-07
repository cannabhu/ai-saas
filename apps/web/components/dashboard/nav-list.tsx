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
