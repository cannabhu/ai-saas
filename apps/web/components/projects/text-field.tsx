import type { ComponentPropsWithoutRef } from "react";
import { cn } from "../ui/cn";

type TextFieldProps = ComponentPropsWithoutRef<"input"> & { label: string };

/** A labelled text input in the dashboard style. */
export function TextField({ label, className, id, ...props }: TextFieldProps) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium" htmlFor={id}>
      {label}
      <input
        id={id}
        className={cn(
          "h-10 w-full rounded-control border border-border bg-glass px-3 text-sm font-normal",
          "placeholder:text-muted focus-visible:outline-2 focus-visible:outline-ring",
          className,
        )}
        {...props}
      />
    </label>
  );
}
