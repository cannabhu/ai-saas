import type { ComponentPropsWithoutRef, ElementType } from "react";
import { cn } from "./cn";

type PanelProps<T extends ElementType> = {
  as?: T;
  /** `strong` is more opaque: for surfaces over busy content (drawers, menus). */
  variant?: "default" | "strong";
} & Omit<ComponentPropsWithoutRef<T>, "as">;

/** A glass panel: translucent, blurred, bordered. The base surface of every screen. */
export function Panel<T extends ElementType = "div">({
  as,
  variant = "default",
  className,
  ...props
}: PanelProps<T>) {
  const Component: ElementType = as ?? "div";
  return (
    <Component
      className={cn(
        "rounded-panel border border-border shadow-glass",
        variant === "strong"
          ? "bg-glass-strong backdrop-blur-glass-strong"
          : "bg-glass backdrop-blur-glass",
        className,
      )}
      {...props}
    />
  );
}
