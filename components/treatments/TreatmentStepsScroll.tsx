"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { TreatmentMechanismStep } from "@/content/treatments/types";
import styles from "./TreatmentStory.module.css";

// HOW IT WORKS (docs/mockups/treatments/11-thermage-page.html).
// Desktop: the section is pinned for 360vh and the steps light up one by one;
// scrolling back turns them off again. Phones: no pinning, each step lights up
// once its figure comes into view. Reduced motion: every step is shown lit.
const MOBILE = "(max-width: 760px)";
const VIBRATION_PATHS = [
  ["M144 338q-17 52 0 104", 0],
  ["M119 325q-17 65 0 130", 1],
  ["M94 312q-17 78 0 156", 2],
  ["M416 338q17 52 0 104", 0],
  ["M441 325q17 65 0 130", 1],
  ["M466 312q17 78 0 156", 2],
] as const;

export function TreatmentStepsScroll({ title, steps, handpiece }: {
  title: React.ReactNode;
  steps: TreatmentMechanismStep[];
  handpiece: { src: string; width: number; height: number };
}) {
  const track = useRef<HTMLElement>(null);
  const items = useRef<Array<HTMLLIElement | null>>([]);
  // null until the script runs: the server HTML shows every step lit.
  const [lit, setLit] = useState<boolean[] | null>(null);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const count = steps.length;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLit(Array(count).fill(true));
      return;
    }
    const mobile = window.matchMedia(MOBILE);
    const seen = new Set<number>();
    const show = (n: number) => setLit((current) => {
      const next = Array.from({ length: count }, (_, index) => index < n);
      return current && current.every((value, index) => value === next[index]) ? current : next;
    });
    const update = () => {
      if (mobile.matches) {
        setLit((current) => {
          const next = Array.from({ length: count }, (_, index) => seen.has(index));
          return current && current.every((value, index) => value === next[index]) ? current : next;
        });
        return;
      }
      const box = element.getBoundingClientRect();
      const progress = -box.top / (box.height - window.innerHeight);
      show(progress < -.12 ? 0 : Math.min(count, 1 + Math.floor(Math.max(0, progress) / .18)));
    };
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const index = items.current.indexOf(entry.target as HTMLLIElement);
        if (index >= 0) seen.add(index);
      });
      if (mobile.matches) update();
    }, { threshold: .45 });
    items.current.forEach((item) => item && observer.observe(item));
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    mobile.addEventListener("change", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      mobile.removeEventListener("change", update);
    };
  }, [steps.length]);

  return (
    <section ref={track} className={`${styles.story} ${styles.track}`} aria-labelledby="mechanism-title">
      <div className={styles.pin}>
        <div className={styles.how}>
          <p className={styles.label}>HOW IT WORKS</p>
          <h2 className={styles.title} id="mechanism-title">{title}</h2>
          <ol className={styles.steps}>
            {steps.map((step, index) => (
              <li
                key={step.title}
                ref={(node) => { items.current[index] = node; }}
                className={`${styles.step} ${step.vibration ? styles.vibrating : ""}`}
                data-on={lit === null || lit[index] ? "" : undefined}
              >
                <div className={styles.fig} role="img" aria-label={step.title}>
                  <div className={styles.can}>
                    <Image className={styles.ba} src={step.base} alt="" fill sizes="(max-width: 760px) calc(100vw - 40px), 248px" />
                    <Image className={styles.fx} src={step.fx} alt="" fill sizes="(max-width: 760px) calc(100vw - 40px), 248px" />
                    <i className={styles.sh} />
                    {step.vibration ? (
                      <svg className={styles.vib} viewBox="0 0 560 950" aria-hidden="true">
                        {VIBRATION_PATHS.map(([d, j]) => <path key={d} style={{ "--j": j } as CSSProperties} d={d} />)}
                      </svg>
                    ) : null}
                    <div className={styles.hd}>
                      <Image src={handpiece.src} alt="" width={handpiece.width} height={handpiece.height} sizes="(max-width: 760px) 42vw, 102px" />
                    </div>
                    {step.layers?.length ? (
                      <ul className={styles.lay} aria-hidden="true">
                        {step.layers.map((layer) => <li key={layer.label} style={{ "--top": layer.top, "--mtop": layer.mobileTop ?? layer.top } as CSSProperties}>{layer.label}</li>)}
                      </ul>
                    ) : null}
                  </div>
                </div>
                <div className={styles.tx}>
                  <div className={styles.h}><span className={styles.n}>{String(index + 1).padStart(2, "0")}</span><h3 className={styles.t}>{step.title}</h3></div>
                  <p className={styles.d}>{step.lines.map((line) => <span key={line}>{line}</span>)}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
