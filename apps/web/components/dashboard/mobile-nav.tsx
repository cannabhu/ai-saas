"use client";

import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Panel } from "../ui/panel";
import { Button } from "../ui/button";
import { NavList } from "./nav-list";
import { Brand } from "./brand";
import { SidebarFooter } from "./sidebar-footer";

/**
 * The menu button and drawer used below 768 px. The theme toggle and the account
 * sit at the bottom of the drawer.
 * The drawer is portaled to <body>: the header's backdrop-filter would otherwise
 * become the containing block for `position: fixed` and trap the drawer inside it.
 */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const drawerId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <div className="md:hidden">
      <Button
        variant="ghost"
        size="sm"
        aria-label="Open menu"
        aria-expanded={open}
        aria-controls={drawerId}
        onClick={() => setOpen(true)}
        className="size-9 px-0"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          className="size-5"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </Button>

      {open
        ? createPortal(
            <div className="fixed inset-0 z-50 md:hidden">
              <button
                type="button"
                aria-label="Close menu"
                tabIndex={-1}
                className="absolute inset-0 bg-overlay"
                onClick={() => setOpen(false)}
              />
              <Panel
                id={drawerId}
                role="dialog"
                aria-modal="true"
                aria-label="Menu"
                variant="strong"
                className="absolute inset-y-2 left-2 flex w-[min(18rem,calc(100vw-4rem))] flex-col gap-6 p-4 shadow-elevated"
              >
                <div className="flex items-center justify-between pl-2">
                  <Brand />
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Close menu"
                    autoFocus
                    onClick={() => setOpen(false)}
                    className="size-9 px-0"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      className="size-5"
                    >
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </Button>
                </div>
                <nav aria-label="Dashboard">
                  <NavList onNavigate={() => setOpen(false)} />
                </nav>
                <SidebarFooter />
              </Panel>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
