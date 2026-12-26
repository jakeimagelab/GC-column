"use client";

import Image from "next/image";
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { TreatmentFaceItem, TreatmentImage } from "@/content/treatments/types";
import styles from "./TreatmentScenes.module.css";
import story from "./TreatmentStory.module.css";
import { useOnScreen } from "./useOnScreen";

// WHO IT SUITS of the shared treatment scenes (docs/mockups/treatments/14 to
// 18): one face photo stays, and the light on it and the text change with the
// scroll, both ways. `lights` are the drawings in the photo's own pixels.
export function TreatmentFaceScroll({ title, image, position, reach, note, items, lights, defs }: {
  title: ReactNode;
  image: TreatmentImage;
  position: { x: number; y: number };
  reach: number;
  note: string;
  items: TreatmentFaceItem[];
  lights: ReactNode[];
  defs: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  useOnScreen(face);

  useEffect(() => {
    const w = track.current, p = pin.current;
    if (!w || !p) return;
    let frame = 0;
    const go = () => {
      frame = 0;
      const progress = -w.getBoundingClientRect().top / (w.offsetHeight - p.offsetHeight || 1);
      setCurrent(progress > .66 ? 2 : progress > .33 ? 1 : 0);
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
  }, []);

  const on = (value: boolean) => value ? "" : undefined;

  return (
    <section className={`${story.story} ${styles.scFit}`} aria-labelledby="suits-title">
      <div ref={track} className={styles.scFitTrack}>
        <div ref={pin} className={styles.scFitPin}>
          <div ref={face} className={styles.scFace}>
            {defs}
            <div className={styles.scPhoto} style={{ "--px": position.x, "--py": position.y, "--reach": reach } as CSSProperties}>
              <Image src={image.src} alt={image.alt} fill sizes="(max-width: 760px) max(100vw, 59vh), max(58vw, 134vh)" />
              {lights.map((light, index) => <svg key={index} className={styles.scLight} data-on={on(index === current)} viewBox="0 0 1448 1086" aria-hidden="true">{light}</svg>)}
            </div>
            <span>{note}</span>
          </div>
          <div className={`${story.wrap} ${styles.scFitWords}`}>
            <div className={styles.scFitTitle}>
              <p className={story.label}>WHO IT SUITS</p>
              <h2 className={story.title} id="suits-title">{title}</h2>
            </div>
            <div className={styles.scFitList}>
              <div className={styles.scFitBars} aria-hidden="true">{items.map((item, index) => <i key={item.title} data-on={on(index <= current)} />)}</div>
              <ol>
                {items.map((item, index) => (
                  <li key={item.title} data-on={on(index === current)}>
                    <small>{String(index + 1).padStart(2, "0")}</small>
                    <h3>{item.title}</h3>
                    <p>{item.lines.map((line, lineIndex) => <Fragment key={line}>{lineIndex ? <br /> : null}{line}</Fragment>)}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
