"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { TreatmentCompare, TreatmentCompareFigure } from "@/content/treatments/types";
import { useInViewMarks } from "./TreatmentInView";
import styles from "./TreatmentStory.module.css";

type CompareRow = TreatmentCompare["rows"][number];

const MOBILE = "(max-width: 760px)";

// COMPARE (docs/mockups/treatments/11-thermage-page.html): three devices on
// the same skin line. Desktop lights the energy from left to right once the
// row is in view. Phones swipe sideways through the devices; the name buttons
// above follow the swipe and swipe to their device when pressed. The page's
// own device is shown first.
export function TreatmentCompareFigures({ title, columns, figures, rows, layers, highlight, label, link }: {
  title: ReactNode;
  columns: string[];
  figures: TreatmentCompareFigure[];
  rows: CompareRow[];
  layers: TreatmentCompare["layers"];
  highlight: number;
  label?: string;
  link?: { href: string; label: string };
}) {
  const { listRef, itemRefs, ready, listSeen, seen } = useInViewMarks(figures.length);
  const start = Math.max(0, Math.min(figures.length - 1, highlight - 1));
  const [current, setCurrent] = useState(start);
  const list = useRef<HTMLUListElement | null>(null);
  const last = figures.length - 1;

  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const mobile = window.matchMedia(MOBILE);
    const room = () => element.scrollWidth - element.clientWidth;
    const follow = () => {
      if (!mobile.matches) return;
      setCurrent(Math.round(element.scrollLeft / (room() || 1) * last));
    };
    // scrollLeft, not scrollIntoView, so the page itself does not scroll.
    const place = () => {
      if (mobile.matches) element.scrollLeft = room() * start / (last || 1);
      setCurrent(start);
    };
    place();
    element.addEventListener("scroll", follow, { passive: true });
    mobile.addEventListener("change", place);
    return () => {
      element.removeEventListener("scroll", follow);
      mobile.removeEventListener("change", place);
    };
  }, [start, last]);

  const go = (index: number) => {
    const element = list.current;
    if (!element) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollTo({ left: (element.scrollWidth - element.clientWidth) * index / (last || 1), behavior: smooth ? "smooth" : "auto" });
  };

  return (
    <section className={`${styles.story} ${styles.cmp}`} aria-labelledby="compare-title">
      <div className={styles.wrap}>
        <p className={styles.label}>COMPARE</p>
        <h2 className={styles.title} id="compare-title">{title}</h2>
        {/* Phones only: the device names. Hidden on wider screens. */}
        <div className={styles.ct} role="group" aria-label="장비 고르기">
          {figures.map((figure, index) => (
            <button key={figure.device.src} type="button" style={{ "--b": figure.color } as CSSProperties} aria-pressed={index === current} onClick={() => go(index)}>
              {columns[index + 1]}
            </button>
          ))}
        </div>
        <ul ref={(node) => { listRef.current = node; list.current = node; }} className={styles.cps} aria-label={label} data-go={!ready || listSeen ? "" : undefined}>
          {figures.map((figure, index) => {
            const me = index + 1 === highlight;
            return (
              <li
                key={figure.device.src}
                ref={(node) => { itemRefs.current[index] = node; }}
                className={`${styles.cpi} ${me ? styles.me : ""}`}
                style={{ "--b": figure.color, "--i": index } as CSSProperties}
                data-go={!ready || seen[index] ? "" : undefined}
                data-cur={index === current ? "" : undefined}
              >
                <div className={styles.cf}>
                  <Image className={styles.ba} src={figure.base} alt="" fill sizes="(max-width: 760px) 84vw, 414px" />
                  <Image className={styles.fx} src={figure.fx} alt="" fill sizes="(max-width: 760px) 84vw, 414px" />
                  <i className={styles.sh} />
                  <Image className={styles.dv} src={figure.device.src} alt={figure.device.alt} width={figure.device.width} height={figure.device.height} sizes="(max-width: 760px) 30vw, 120px" />
                  {layers?.length ? (
                    <ul className={styles.lay} aria-hidden="true">
                      {layers.map((layer) => <li key={layer.label} style={{ "--top": layer.top, "--mtop": layer.mobileTop ?? layer.top } as CSSProperties}>{layer.label}</li>)}
                    </ul>
                  ) : null}
                </div>
                <h3>{columns[index + 1]}</h3>
                <dl>
                  {rows.map((row) => (
                    <div key={row.label}>
                      <dt>{row.label}</dt>
                      <dd className={row.strong ? styles.k : undefined}>{row.values[index]}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            );
          })}
        </ul>
        {link ? <Link className={styles.more} href={link.href}>{link.label}</Link> : null}
      </div>
    </section>
  );
}
