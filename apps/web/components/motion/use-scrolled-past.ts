"use client";

import { useEffect, useRef, useState } from "react";

/**
 * True once the page has scrolled past `threshold` px (a function gets the
 * viewport height, e.g. `(vh) => vh` for one screen). Reads scroll position at
 * most once per frame; the listener is passive. False on the server.
 */
export function useScrolledPast(threshold: number | ((viewportHeight: number) => number)): boolean {
  const [past, setPast] = useState(false);
  const thresholdRef = useRef(threshold);
  useEffect(() => {
    thresholdRef.current = threshold;
  });

  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const t = thresholdRef.current;
      const limit = typeof t === "function" ? t(window.innerHeight) : t;
      setPast(window.scrollY > limit);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return past;
}
