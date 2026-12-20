"use client";

import { useEffect } from "react";
import { isVisualEditingMode } from "@/lib/motion";

export function ColumnDetailMotion() {
  useEffect(() => {
    const page = document.querySelector<HTMLElement>("[data-column-detail-page]");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!page || reduce.matches || isVisualEditingMode() || !("IntersectionObserver" in window)) return;

    const markers = Array.from(page.querySelectorAll<HTMLElement>("[data-section-number]"));
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (!reduce.matches) entry.target.setAttribute("data-section-number-active", "");
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.1 });
    markers.forEach((marker) => observer.observe(marker));

    return () => {
      observer.disconnect();
      markers.forEach((marker) => marker.removeAttribute("data-section-number-active"));
    };
  }, []);

  return null;
}
