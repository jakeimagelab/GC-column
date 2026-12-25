"use client";

import Image, { getImageProps } from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { TreatmentMechanismStep } from "@/content/treatments/types";
import styles from "./TreatmentStory.module.css";

// HOW IT WORKS (docs/mockups/treatments/11-thermage-page.html).
// Desktop: the section is pinned for 360vh and the steps light up one by one;
// scrolling back turns them off again. Reduced motion: every step is shown lit.
// Phones: one scene stays pinned under the site's header while the steps
// change (the mockup's "모바일" script): the skin stays where it is and only
// the effect changes. Scrolling back steps back.
const MOBILE = "(max-width: 760px)";
const DESKTOP_SIZES = "(max-width: 760px) calc(100vw - 40px), 248px";
const HANDPIECE_SIZES = "(max-width: 760px) 42vw, 102px";
// Phones take this in place of the desktop-only effect picture, so it is not downloaded.
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const VIBRATION_PATHS = [
  ["M144 338q-17 52 0 104", 0],
  ["M119 325q-17 65 0 130", 1],
  ["M94 312q-17 78 0 156", 2],
  ["M416 338q17 52 0 104", 0],
  ["M441 325q17 65 0 130", 1],
  ["M466 312q17 78 0 156", 2],
] as const;

function Vibration() {
  return (
    <svg className={styles.vib} viewBox="0 0 560 950" aria-hidden="true">
      {VIBRATION_PATHS.map(([d, j]) => <path key={d} style={{ "--j": j } as CSSProperties} d={d} />)}
    </svg>
  );
}

// The step picture: base and effect on desktop, the step's own picture on
// phones (twice as wide as the scene, so the skin reaches both edges).
function StepPicture({ step }: { step: TreatmentMechanismStep }) {
  const { props: base } = getImageProps({ src: step.base, alt: "", fill: true, sizes: DESKTOP_SIZES });
  const { props: fx } = getImageProps({ src: step.fx, alt: "", fill: true, sizes: DESKTOP_SIZES });
  const mobile = step.mobile ? getImageProps({ src: step.mobile, alt: "", fill: true, sizes: "200vw" }).props : undefined;
  return (
    <>
      <picture>
        {mobile ? <source media={MOBILE} srcSet={mobile.srcSet} sizes={mobile.sizes} /> : null}
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <img {...base} className={styles.ba} />
      </picture>
      <picture>
        {mobile ? <source media={MOBILE} srcSet={BLANK} /> : null}
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <img {...fx} className={styles.fx} />
      </picture>
    </>
  );
}

export function TreatmentStepsScroll({ title, steps, handpiece }: {
  title: React.ReactNode;
  steps: TreatmentMechanismStep[];
  handpiece: { src: string; width: number; height: number };
}) {
  const track = useRef<HTMLElement>(null);
  const how = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const scene = useRef<HTMLLIElement>(null);
  // null until the script runs: the server HTML shows every step lit.
  const [lit, setLit] = useState<boolean[] | null>(null);
  const layers = steps.find((step) => step.layers?.length)?.layers;
  const phoneScene = steps.every((step) => step.mobile);

  useEffect(() => {
    const element = track.current, box = how.current, ol = list.current, overlay = scene.current;
    if (!element || !box || !ol) return;
    const count = steps.length;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = window.matchMedia(MOBILE);
    const show = (n: number) => setLit((current) => {
      const next = Array.from({ length: count }, (_, index) => index < n);
      return current && current.every((value, index) => value === next[index]) ? current : next;
    });
    const mark = (name: string, on: boolean) => {
      if (!overlay || overlay.hasAttribute(name) === on) return;
      if (on) overlay.setAttribute(name, "");
      else overlay.removeAttribute(name);
    };
    const update = () => {
      if (mobile.matches && phoneScene) {
        // The list stays pinned while the space after it (300svh) scrolls by.
        const head = parseFloat(getComputedStyle(ol).top) || 0;
        const hold = parseFloat(getComputedStyle(box, "::after").height) || 1;
        const progress = (head + ol.offsetHeight + hold - box.getBoundingClientRect().bottom) / hold;
        const n = progress < .14 ? 1 : Math.min(count, 1 + Math.floor((progress - .14) / .19) + 1);
        show(n);
        mark("data-in", progress > -.4);
        mark("data-bz", Boolean(steps[n - 1]?.vibration));
        return;
      }
      if (reduced) {
        show(count);
        return;
      }
      const rect = element.getBoundingClientRect();
      const progress = -rect.top / (rect.height - window.innerHeight);
      show(progress < -.12 ? 0 : Math.min(count, 1 + Math.floor(Math.max(0, progress) / .18)));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    mobile.addEventListener("change", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      mobile.removeEventListener("change", update);
    };
  }, [steps, phoneScene]);

  return (
    <section ref={track} className={`${styles.story} ${styles.track}`} aria-labelledby="mechanism-title">
      <div className={styles.pin}>
        <div ref={how} className={`${styles.how} ${phoneScene ? styles.howScene : ""}`}>
          <p className={styles.label}>HOW IT WORKS</p>
          <h2 className={styles.title} id="mechanism-title">{title}</h2>
          <ol ref={list} className={styles.steps}>
            {steps.map((step, index) => (
              <li
                key={step.title}
                className={`${styles.step} ${step.vibration ? styles.vibrating : ""}`}
                style={{ "--n": index + 1 } as CSSProperties}
                data-on={lit === null || lit[index] ? "" : undefined}
              >
                <div className={styles.fig} role="img" aria-label={step.title}>
                  <div className={styles.can}>
                    <StepPicture step={step} />
                    <i className={styles.sh} />
                    {step.vibration ? <Vibration /> : null}
                    <div className={styles.hd}>
                      <Image src={handpiece.src} alt="" width={handpiece.width} height={handpiece.height} sizes={HANDPIECE_SIZES} />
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
            {phoneScene ? (
              // Phones only: the one handpiece, its shadow and vibration, and
              // the layer names, over every step. Hidden on wider screens.
              <li ref={scene} className={styles.stx} aria-hidden="true">
                <div className={styles.can}>
                  <i className={styles.sh} />
                  <Vibration />
                  <div className={styles.hd}>
                    <Image src={handpiece.src} alt="" width={handpiece.width} height={handpiece.height} sizes={HANDPIECE_SIZES} />
                  </div>
                  {layers?.length ? (
                    <ul className={styles.lay}>
                      {layers.map((layer) => <li key={layer.label} style={{ "--top": layer.top } as CSSProperties}>{layer.label}</li>)}
                    </ul>
                  ) : null}
                </div>
              </li>
            ) : null}
          </ol>
        </div>
      </div>
    </section>
  );
}
