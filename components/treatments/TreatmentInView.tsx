"use client";

import { useEffect, useRef, useState } from "react";

// Marks elements once they come into view (data-go), for the compare figures
// and the "어떤 분께 맞을까요?" list. Before the script runs nothing is
// marked hidden, so the server HTML shows everything; reduced motion marks
// everything at once.
export function useInViewMarks(count: number, threshold = .4) {
  const list = useRef<HTMLElement | null>(null);
  const items = useRef<Array<HTMLElement | null>>([]);
  const [ready, setReady] = useState(false);
  const [listSeen, setListSeen] = useState(false);
  const [seen, setSeen] = useState<boolean[]>(() => Array(count).fill(false));

  useEffect(() => {
    setReady(true);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setListSeen(true);
      setSeen(Array(count).fill(true));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        if (entry.target === list.current) {
          setListSeen(true);
          return;
        }
        const index = items.current.indexOf(entry.target as HTMLElement);
        if (index >= 0) setSeen((current) => current.map((value, position) => value || position === index));
      });
    }, { threshold });
    if (list.current) observer.observe(list.current);
    items.current.forEach((item) => item && observer.observe(item));
    return () => observer.disconnect();
  }, [count, threshold]);

  return { listRef: list, itemRefs: items, ready, listSeen, seen };
}
