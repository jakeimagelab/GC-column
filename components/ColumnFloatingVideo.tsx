"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import styles from "./ColumnFloatingVideo.module.css";

export function ColumnFloatingVideo({ poster, duration }: { poster?: string; duration?: string }) {
  const [pastVideo, setPastVideo] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const target = document.getElementById("column-video");
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => {
      setPastVideo(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    }, { threshold: 0 });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  if (!pastVideo || dismissed) return null;

  const replay = () => {
    const target = document.getElementById("column-video");
    target?.scrollIntoView({ block: "start" });
    target?.querySelector<HTMLButtonElement>("[data-video-play]")?.click();
  };

  return (
    <div className={styles.mini}>
      <button type="button" className={styles.pv} onClick={replay} aria-label="영상으로 다시 보기">
        {poster ? <Image src={poster} alt="" fill sizes="54px" /> : null}
      </button>
      <button type="button" className={styles.body} onClick={replay}>
        <small><span className={styles.kicker}>DOCTOR&apos;S ANSWER{duration ? " · " : ""}</span>{duration}</small>
        <b>영상으로 다시 보기</b>
      </button>
      <button type="button" className={styles.close} onClick={() => setDismissed(true)} aria-label="닫기">✕</button>
    </div>
  );
}
