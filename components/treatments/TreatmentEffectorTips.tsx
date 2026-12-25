"use client";

import Image from "next/image";
import { Fragment, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { montserratMedium } from "@/app/fonts";
import type { TreatmentEffectorTips as Tips } from "@/content/treatments/types";
import { useInViewMarks } from "./TreatmentInView";
import styles from "./TreatmentDescent.module.css";
import story from "./TreatmentStory.module.css";

const ease = (value: number) => {
  const x = Math.min(1, Math.max(0, value));
  return x * x * (3 - 2 * x);
};

// EFFECTOR · TIPS (docs/mockups/treatments/13-xerf-page.html). Wide screens:
// both tips side by side; each comes in once in view, then its dimension
// lines. Phones: pinned for 230vh while the first tip leaves to the left and
// the second comes in from the right; scrolling back reverses it. Reduced
// motion: the tips change without sliding.
export function TreatmentEffectorTips({ title, tips }: { title: ReactNode; tips: Tips }) {
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLUListElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const { itemRefs, ready, seen } = useInViewMarks(tips.items.length);

  useEffect(() => {
    const a = track.current, p = pin.current, r = row.current, b = bars.current;
    if (!a || !p || !r || !b) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mq = window.matchMedia("(max-width: 760px)");
    let frame = 0;
    const go = () => {
      frame = 0;
      const progress = -a.getBoundingClientRect().top / (a.offsetHeight - p.offsetHeight || 1);
      let place = mq.matches ? ease((progress - .24) / .5) : 0;
      if (reduced) place = Math.round(place);
      r.style.setProperty("--p", place.toFixed(4));
      [...b.children].forEach((bar, index) => { if (index === (place > .5 ? 1 : 0)) bar.setAttribute("data-on", ""); else bar.removeAttribute("data-on"); });
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(go); };
    go();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      r.style.removeProperty("--p");
    };
  }, []);

  return (
    <section className={`${story.story} ${styles.story} ${styles.tips}`} aria-labelledby="tips-title">
      <div className={`${story.wrap} ${styles.wrap}`}>
        <div ref={track} className={styles.slide}>
          <div ref={pin} className={styles.hold}>
            <p className={story.label}>EFFECTOR · TIPS</p>
            <h2 className={`${story.title} ${styles.title}`} id="tips-title">{title}</h2>
            <div ref={bars} className={styles.bars} aria-hidden="true">{tips.items.map((tip, index) => <i key={tip.code} data-on={index === 0 ? "" : undefined} />)}</div>
            <ul ref={row} className={styles.row}>
              {tips.items.map((tip, index) => (
                <li key={tip.code} ref={(node) => { itemRefs.current[index] = node; }} className={styles.tip} style={{ "--i": index } as CSSProperties} data-go={!ready || seen[index] ? "" : undefined}>
                  <div className={styles.figure}>
                    <div className={styles.drawing}>
                      {/* Also the tip still outside the screen on phones, so that it does not slide in empty. */}
                      <Image src={tip.image.src} alt={tip.image.alt} width={940} height={781} sizes="(max-width: 760px) 90vw, 560px" loading="eager" fetchPriority="low" />
                      <svg viewBox="0 0 1300 1080" aria-hidden="true"><path d={tip.lines} /></svg>
                      <span className={`${styles.across} ${montserratMedium.className}`} style={{ left: tip.width.left, top: tip.width.top }}>{tip.width.text}</span>
                      <span className={`${styles.down} ${montserratMedium.className}`} style={{ left: tip.height.left, top: tip.height.top }}>{tip.height.text}</span>
                    </div>
                  </div>
                  <small className={montserratMedium.className}>{tip.code}</small>
                  <h3><i aria-hidden="true" style={{ width: tip.swatch.width, height: tip.swatch.height, borderRadius: tip.swatch.radius, background: tip.swatch.color }} />{tip.size}<em>{tip.unit}</em></h3>
                  <b>{tip.area}</b>
                  <p>{tip.desc.split("\n").map((line, lineIndex) => <Fragment key={line}>{lineIndex ? <br /> : null}{line}</Fragment>)}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className={styles.credit}>{tips.note}</p>
      </div>
    </section>
  );
}
