"use client";

import Image from "next/image";
import { Fragment, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { TreatmentShots } from "@/content/treatments/types";
import styles from "./TreatmentStory.module.css";

function Lines({ text }: { text: string }) {
  return text.split("\n").map((line, index, lines) => <Fragment key={`${line}-${index}`}>{line}{index < lines.length - 1 ? <br /> : null}</Fragment>);
}

// SHOTS (docs/mockups/treatments/12-ulthera-page.html, last script). Pinned
// for 270vh (260vh on phones): the first option's dots light up as the
// section arrives, and past `switchAt` the second option takes over and adds
// its dots. Scrolling back reverses it. Reduced motion: no pinning, both
// options and all dots shown.
export function TreatmentShotsScroll({ shots, title, children }: { shots: TreatmentShots; title: ReactNode; children?: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const a = track.current, f = view.current, sg = bars.current, hs = list.current;
    if (!a || !f || !sg || !hs) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const items = [...hs.children, ...sg.children];
    const mark = (el: Element, name: string, on: boolean) => { if (on) el.setAttribute(name, ""); else el.removeAttribute(name); };
    let frameId = 0;
    let state = "";
    const go = () => {
      frameId = 0;
      const rect = a.getBoundingClientRect();
      const p = -rect.top / (rect.height - innerHeight);
      const first = reduced || p > -.25;
      const second = reduced || p > shots.switchAt;
      const next = `${first}${second}`;
      if (next === state) return;
      state = next;
      mark(f, "data-go1", first);
      mark(f, "data-go2", second);
      const n = second ? 1 : 0;
      items.forEach((item) => mark(item, "data-on", reduced || [...item.parentElement!.children].indexOf(item) === n));
    };
    const onScroll = () => { if (!frameId) frameId = requestAnimationFrame(go); };
    go();
    if (!reduced) {
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll);
    }
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [shots.switchAt]);

  const [first, second] = shots.options;

  return (
    <section className={`${styles.story} ${styles.shs}`} aria-labelledby="shots-title">
      <div ref={track} className={`${styles.hk} ${styles.sk}`}>
        <div className={styles.hp}>
          <div className={styles.wrap}>
            <div className={styles.hh}>
              <p className={styles.label}>SHOTS</p>
              <h2 className={styles.title} id="shots-title">{title}</h2>
            </div>
            <div ref={view} className={`${styles.hv} ${styles.hvFace}`} role="img" aria-label={shots.label}>
              <Image src={shots.image.src} alt="" fill sizes="(max-width: 760px) 140vw, 840px" />
              <svg className={styles.fd} viewBox={`0 0 ${shots.image.width} ${shots.image.height}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <g className={styles.da}>{first.dots.map(([cx, cy, d]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="5.6" style={{ "--d": `${d}s` } as CSSProperties} />)}</g>
                <g className={styles.db}>{second.dots.map(([cx, cy, d]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="5.6" style={{ "--d": `${d}s` } as CSSProperties} />)}</g>
              </svg>
            </div>
            <div ref={bars} className={styles.sg4} aria-hidden="true">{shots.options.map((option, index) => <i key={option.count} data-on={index === 0 ? "" : undefined} />)}</div>
            <ol ref={list} className={styles.hs}>
              {shots.options.map((option, index) => (
                <li key={option.count} data-on={index === 0 ? "" : undefined}>
                  <div className={styles.r}><h3>{option.count}<em>{option.unit}</em></h3></div>
                  <div className={styles.x}><p><Lines text={option.desc} /><br />{option.areas.map((area) => <span key={area}>{area}</span>)}</p></div>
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
