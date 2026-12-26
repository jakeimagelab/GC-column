"use client";

import { useEffect, type RefObject } from "react";

// Marks an element (data-live) while it is on screen. The repeating motions of
// the shared treatment scenes run only under that mark; with reduced motion it
// is never set. `onChange` hears of each change.
export function useOnScreen(ref: RefObject<HTMLElement | null>, onChange?: (live: boolean) => void, threshold = 0) {
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver((entries) => {
      const live = entries[entries.length - 1].isIntersecting;
      if (live) el.setAttribute("data-live", ""); else el.removeAttribute("data-live");
      onChange?.(live);
    }, { threshold });
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.removeAttribute("data-live");
      onChange?.(false);
    };
  }, [ref, onChange, threshold]);
}
