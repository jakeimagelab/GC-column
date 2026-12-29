"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import styles from "./TreatmentSwitcher.module.css";

export type TreatmentSwitcherItem = { slug: string; label: string; href: string; color: string };

// Row height with the names shown, and the space kept above and below the list.
const ROW = 24;
const MARGIN = 30;

// The other treatments of the same category, on the left edge of wide screens
// (docs/mockups/treatments/19-treatment-switcher.html, .swL). It comes in after the
// first screen and steps aside while it would lie over a [data-switcher-hide] block:
// dark grounds and full-screen photos, where the names cannot be read.
// Up to 1023px TreatmentMoreRow takes its place.
export function TreatmentSwitcher({ items, current, label }: { items: readonly TreatmentSwitcherItem[]; current: string; label: string }) {
  const [visible, setVisible] = useState(false);
  const half = items.length * ROW / 2 + MARGIN;

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const height = window.innerHeight;
      const top = height / 2 - half;
      const bottom = height / 2 + half;
      const covered = () => [...document.querySelectorAll("[data-switcher-hide]")].some((block) => {
        const box = block.getBoundingClientRect();
        return box.top < bottom && box.bottom > top;
      });
      setVisible(window.scrollY > height * .6 && !covered());
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    schedule();
    // Also when the page itself changes height (an opened FAQ answer).
    const resize = new ResizeObserver(schedule);
    resize.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [half, current]);

  return (
    <nav className={`${styles.list} ${visible ? styles.visible : ""}`} aria-label={label} data-treatment-switcher="">
      {items.map((item) => {
        const style = { "--c": item.color } as CSSProperties;
        const inner = <><i aria-hidden="true" /><b>{item.label}</b></>;
        return item.slug === current
          ? <span key={item.slug} aria-current="page" style={style}>{inner}</span>
          : <Link key={item.slug} href={item.href} style={style}>{inner}</Link>;
      })}
    </nav>
  );
}
