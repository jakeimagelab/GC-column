"use client";

import Image from "next/image";
import { Fragment, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { montserratMedium } from "@/app/fonts";
import type { TreatmentTogether } from "@/content/treatments/types";
import styles from "./TreatmentStory.module.css";

// TOGETHER (docs/mockups/treatments/13-xerf-page.html): the same pinned scene
// as SHOTS. Past `switchAt` the second treatment is added in the picture, on
// the depth ruler and in the list; scrolling back takes it away. Reduced
// motion: the same two states, without the fades.
export function TreatmentTogetherScroll({ together, title, children }: { together: TreatmentTogether; title: ReactNode; children?: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const a = track.current, p = pin.current, v = view.current, sg = bars.current, hs = list.current;
    if (!a || !p || !v || !sg || !hs) return;
    const mark = (el: Element, name: string, on: boolean) => { if (on) el.setAttribute(name, ""); else el.removeAttribute(name); };
    let frame = 0;
    const go = () => {
      frame = 0;
      const added = -a.getBoundingClientRect().top / (a.offsetHeight - p.offsetHeight || 1) > together.switchAt;
      mark(v, "data-added", added);
      for (const group of [hs, sg]) [...group.children].forEach((item, index) => mark(item, "data-on", index === (added ? 1 : 0)));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(go); };
    go();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [together.switchAt]);

  return (
    <section className={styles.story} aria-labelledby="together-title">
      <div ref={track} className={`${styles.hk} ${styles.tgt}`}>
        <div ref={pin} className={styles.hp}>
          <div className={styles.wrap}>
            <div className={styles.hh}>
              <p className={styles.label}>TOGETHER</p>
              <h2 className={styles.title} id="together-title">{title}</h2>
            </div>
            <div ref={view} className={`${styles.hv} ${styles.hvSkin}`}>
              <div className={styles.tgi} role="img" aria-label={together.label}>
                {together.images.map((src) => <Image key={src} src={src} alt="" fill sizes="(max-width: 760px) 100vw, 840px" />)}
              </div>
              <ul className={styles.rul} aria-hidden="true">
                {together.layers.map((layer) => <li key={layer.label} style={{ "--a": layer.top, "--h": layer.height } as CSSProperties}>{layer.label}</li>)}
              </ul>
            </div>
            <div ref={bars} className={styles.sg4} aria-hidden="true">{together.options.map((option, index) => <i key={option.name} data-on={index === 0 ? "" : undefined} />)}</div>
            <ol ref={list} className={styles.hs}>
              {together.options.map((option, index) => (
                <li key={option.name} data-on={index === 0 ? "" : undefined}>
                  <div className={styles.r}><h3>{option.added ? <><em className={montserratMedium.className}>+</em> </> : null}{option.name}</h3></div>
                  <div className={styles.x}><p>{option.lines.map((line, lineIndex) => <Fragment key={line}>{lineIndex ? <br /> : null}{line}</Fragment>)}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
      {children}
    </section>
  );
}
