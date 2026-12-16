import { useEffect, useRef } from "react";

/**
 * Scrolls an element into view when `key` changes (used when paging).
 * Compares against the previous key rather than a "first render" flag,
 * so React's double-run of effects in development doesn't scroll on load.
 */
export function useScrollTo(key: unknown, elementId: string) {
  const previous = useRef(key);
  useEffect(() => {
    if (previous.current === key) return;
    previous.current = key;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(elementId)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, [key, elementId]);
}
