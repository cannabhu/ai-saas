import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost";
export type ButtonSize = "sm" | "md";

const base =
  "inline-flex items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap " +
  // Colours always transition; translate/scale only when motion is allowed, so
  // switching reduced motion on mid-hover stops the button at once.
  "transition-[color,background-color,border-color,opacity,box-shadow] duration-150 ease-out " +
  "motion-safe:transition-[color,background-color,border-color,opacity,box-shadow,translate,scale] " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring " +
  "disabled:cursor-not-allowed disabled:opacity-45 " +
  // Hover lift and press feedback, only with motion allowed and never when disabled.
  "motion-safe:not-disabled:hover:-translate-y-px motion-safe:not-disabled:active:translate-y-0 motion-safe:not-disabled:active:scale-[0.97]";

const variants: Record<ButtonVariant, string> = {
  // The accent with near-black text (5.7:1). Secondary and ghost stay monochrome.
  primary: "bg-accent text-accent-foreground shadow-glass enabled:hover:bg-accent-hover",
  secondary:
    "border border-border bg-glass text-foreground backdrop-blur-glass enabled:hover:bg-surface-hover",
  ghost: "text-foreground enabled:hover:bg-surface",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-sm",
};

/** Class names for a button look, for links styled as buttons. */
export function buttonClasses(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className?: string,
): string {
  return cn(base, variants[variant], sizes[size], className);
}

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return <button type={type} className={buttonClasses(variant, size, className)} {...props} />;
}
