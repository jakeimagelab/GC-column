"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { concernMarks } from "@/content/concern-marks";
import { concerns, concernsPage, skinLayers } from "@/content/concerns";
import { PenMarks } from "./PenMarks";
import styles from "./concerns.module.css";

const picture = { width: 1122, height: 1360, sizes: "(max-width: 900px) 70vw, 560px" } as const;

// The skin section stays while the six concerns scroll by. The concern whose top
// has passed the start line is the current one (-1 above the first).
export function ConcernLayers() {
  const root = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(-1);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const articles = [...element.querySelectorAll("article")];
    const update = () => {
      const line = window.innerHeight * (window.innerWidth > 900 ? .55 : .72);
      setCurrent(articles.findLastIndex((article) => article.getBoundingClientRect().top < line));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  // The pictures load together a little before the section, so that none is
  // still missing when its turn comes.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setNear(true);
      observer.disconnect();
    }, { rootMargin: "700px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const layers = concerns[current]?.layers;

  return (
    <div className={styles.layers} ref={root}>
      <div className={styles.figure}>
        <div className={styles.drawing} data-on={layers ? "" : undefined}>
          <div className={styles.skin} role="img" aria-label={concernsPage.start.pictureLabel}>
            <Image {...picture} alt="" src={concernsPage.start.base} loading="lazy" />
            {near ? concerns.flatMap((concern, index) => concern.pictures.map(({ src, after }) => (
              <Image {...picture} alt="" key={src} src={src} loading="eager" decoding="sync" className={styles.change} data-show={index === current ? "" : undefined} style={{ "--w": `${after}s` } as CSSProperties} />
            ))) : null}
            <svg viewBox="0 0 1122 1360" preserveAspectRatio="xMinYMid meet" aria-hidden="true">
              {skinLayers.map(({ id, top, height }) => <rect key={id} className={styles.veil} data-active={layers?.includes(id) ? "" : undefined} x="-20" y={top} width="1170" height={height} />)}
              {concerns.map(({ number }, index) => (
                <g key={number} className={styles.memo} data-drawing={index === current ? "" : undefined}><PenMarks id={`concern-pen-${number}`} marks={concernMarks[index]} /></g>
              ))}
            </svg>
          </div>
          {skinLayers.map(({ id, name, label }) => <span key={id} className={styles.layerName} data-active={layers?.includes(id) ? "" : undefined} style={{ top: `${label}%` }}>{name}</span>)}
        </div>
      </div>
      <div>
        {concerns.map((concern, index) => (
          <article key={concern.number} className={styles.concern} data-current={index === current ? "" : undefined}>
            <span className={styles.number}>{concern.number}</span>
            <h3>{concern.name}</h3>
            <Image className={styles.photo} src={concern.photo} alt="" width={960} height={720} sizes="400px" />
            <p>{concern.lines.map((line) => <span className={styles.line} key={line}>{line}</span>)}</p>
            <div className={styles.lookAt}><b>{concernsPage.start.lookAtLabel}</b>{concern.lookAt}</div>
          </article>
        ))}
      </div>
    </div>
  );
}
