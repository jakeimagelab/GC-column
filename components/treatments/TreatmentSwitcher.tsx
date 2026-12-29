"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import styles from "./TreatmentSwitcher.module.css";

export type TreatmentSwitcherItem = { slug: string; label: string; href: string };

// The site header's height on wide screens: the bar comes in once it has scrolled away.
const HEADER = 72;

// Treatment pages above 640px, where the site header scrolls away with the page:
// a bar at the top centre with the other treatments of the same category.
// Phones keep their fixed header, so the bar is not shown there.
export function TreatmentSwitcher({ items, current, label }: { items: readonly TreatmentSwitcherItem[]; current: string; label: string }) {
  const [visible, setVisible] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const update = () => setVisible(window.scrollY > HEADER);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  // Where the names do not all fit, the bar scrolls sideways: start at this page's name.
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>("[aria-current]");
    if (!visible || !nav || !active) return;
    nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
  }, [visible, current]);

  return (
    <nav ref={navRef} className={`${styles.bar} ${visible ? styles.visible : ""}`} aria-label={label} data-treatment-switcher="">
      {items.map((item) => item.slug === current
        ? <span key={item.slug} aria-current="page">{item.label}</span>
        : <Link key={item.slug} href={item.href}>{item.label}</Link>)}
    </nav>
  );
}
