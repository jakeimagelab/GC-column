"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import type { ColumnTextStyle as Typography } from "@/content/types";
import { typographyCss } from "@/lib/columnTypography";

// Measure the actual rendered glyphs (including bold/serif and Korean word
// grouping). Only compress orphan endings; never force nowrap or clip text.
export function useFitColumnLine(ref: RefObject<HTMLElement | null>, typography: Typography | undefined, content: unknown) {
  useEffect(() => {
    const node = ref.current;
    if (!node || !typography?.fitLine) return;
    let frame = 0;
    let live = true;
    const initialSpacing = typographyCss(typography)?.letterSpacing ?? "";
    const measure = () => {
      frame = 0;
      node.style.letterSpacing = initialSpacing;
      if (!node.clientWidth) return;
      const base = parseFloat(getComputedStyle(node).letterSpacing) || 0;
      const fontSize = parseFloat(getComputedStyle(node).fontSize);
      const range = document.createRange();
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const tail: { text: Text; offset: number }[] = [];
      for (let current = walker.nextNode(); current; current = walker.nextNode()) {
        const text = current as Text;
        for (let i = Math.max(0, text.length - 5); i < text.length; i++) {
          if (!text.data[i].trim()) continue;
          tail.push({ text, offset: i });
          if (tail.length > 5) tail.shift();
        }
      }
      if (tail.length < 2) return;
      const rows = () => {
        range.selectNodeContents(node);
        const tops: number[] = [];
        for (const rect of range.getClientRects()) if (rect.width > 0 && !tops.some((top) => Math.abs(top - rect.top) < fontSize * .55)) tops.push(rect.top);
        return tops.length;
      };
      const initial = rows();
      if (initial <= 1) return;
      const lastTops = tail.map(({ text, offset }) => {
        range.setStart(text, offset);
        range.setEnd(text, offset + 1);
        return range.getBoundingClientRect().top;
      });
      const last = lastTops.at(-1)!;
      if (lastTops.filter((top) => Math.abs(top - last) < fontSize * .55).length > 3) return;
      for (let step = 1; step <= 5; step++) {
        node.style.letterSpacing = `${Math.max(-.05 * fontSize, base - step * .01 * fontSize)}px`;
        if (rows() < initial && node.scrollWidth <= node.clientWidth + 1) return;
      }
      node.style.letterSpacing = initialSpacing;
    };
    const schedule = () => { if (live && !frame) frame = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(schedule);
    // Observe width of the parent rather than the text height we adjust.
    if (node.parentElement) observer.observe(node.parentElement);
    document.fonts.ready.then(schedule);
    window.addEventListener("resize", schedule);
    schedule();
    return () => { live = false; observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener("resize", schedule); node.style.letterSpacing = initialSpacing; };
  }, [ref, typography, content]);
}

export function ColumnTextStyle({ typography, children }: { typography?: Typography; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useFitColumnLine(ref, typography, children);
  if (!typography) return <>{children}</>;
  return <span ref={ref} data-column-typography="" data-fit-line={typography.fitLine || undefined} style={{ display: "block", ...typographyCss(typography) }}>{children}</span>;
}
