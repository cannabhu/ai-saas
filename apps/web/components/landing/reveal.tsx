"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../ui";

type RevealProps = {
  children: ReactNode;
  className?: string;
  /** Delay in ms, for staggering items in a row. */
  delay?: number;
};

/**
 * Fades and lifts its children in when they scroll into view.
 * All motion classes are `motion-safe:`, so with reduced motion the content is
 * simply shown, with no transition.
 */
export function Reveal({ children, className, delay = 0 }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-visible={visible}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={cn(
        "motion-safe:transition motion-safe:duration-700 motion-safe:ease-out",
        !visible && "motion-safe:translate-y-6 motion-safe:opacity-0",
        className,
      )}
    >
      {children}
    </div>
  );
}
