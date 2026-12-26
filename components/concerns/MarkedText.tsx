"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./concerns.module.css";

// Bold words with a gold highlighter that is drawn once, when they come into view.
export function MarkedText({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      element.dataset.marked = "";
      observer.disconnect();
    }, { threshold: 1, rootMargin: "0px 0px -15% 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <b className={styles.marked} ref={ref}>{children}</b>;
}
