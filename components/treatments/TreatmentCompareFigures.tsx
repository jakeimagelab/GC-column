"use client";

import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { TreatmentCompare, TreatmentCompareFigure } from "@/content/treatments/types";
import { useInViewMarks } from "./TreatmentInView";
import styles from "./TreatmentStory.module.css";

type CompareRow = TreatmentCompare["rows"][number];

// COMPARE (docs/mockups/treatments/11-thermage-page.html): three devices on
// the same skin line. Desktop lights the energy from left to right once the
// row is in view; phones light each figure as it comes into view.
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
  return (
    <section className={`${styles.story} ${styles.cmp}`} aria-labelledby="compare-title">
      <div className={styles.wrap}>
        <p className={styles.label}>COMPARE</p>
        <h2 className={styles.title} id="compare-title">{title}</h2>
        <ul ref={(node) => { listRef.current = node; }} className={styles.cps} aria-label={label} data-go={!ready || listSeen ? "" : undefined}>
          {figures.map((figure, index) => {
            const me = index + 1 === highlight;
            return (
              <li
                key={figure.device.src}
                ref={(node) => { itemRefs.current[index] = node; }}
                className={`${styles.cpi} ${me ? styles.me : ""}`}
                style={{ "--b": figure.color, "--i": index } as CSSProperties}
                data-go={!ready || seen[index] ? "" : undefined}
              >
                <div className={styles.cf}>
                  <Image className={styles.ba} src={figure.base} alt="" fill sizes="(max-width: 760px) calc(100vw - 40px), 414px" />
                  <Image className={styles.fx} src={figure.fx} alt="" fill sizes="(max-width: 760px) calc(100vw - 40px), 414px" />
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
