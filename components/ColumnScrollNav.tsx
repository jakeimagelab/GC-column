"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { HomeQuestionTrigger } from "@/components/HomeQuestionTrigger";
import styles from "./ColumnScrollNav.module.css";

export type TocItem = { id: string; label: string };

type ColumnScrollNavProps = {
  tocItems: TocItem[];
  sectionIds: string[];
  askLabel: string;
  logoTop: string;
  logoBottom: string;
};

export function ColumnScrollNav({ tocItems, sectionIds, askLabel, logoTop, logoBottom }: ColumnScrollNavProps) {
  const [activeId, setActiveId] = useState(tocItems[0]?.id ?? "");
  const [open, setOpen] = useState(false);
  const [pastHero, setPastHero] = useState(false);
  const progressRef = useRef<HTMLSpanElement>(null);

  // The nav stays fully hidden while the hero is still on screen - it should
  // only appear once the reader has scrolled past it, not sit visibly right
  // under the hero in normal document flow.
  useEffect(() => {
    const hero = document.querySelector<HTMLElement>("[data-detail-hero]");
    if (!hero) { setPastHero(true); return; }
    const observer = new IntersectionObserver(([entry]) => setPastHero(!entry.isIntersecting), { rootMargin: "-1px 0px 0px 0px" });
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const elements = tocItems.flatMap((item) => {
      const element = document.getElementById(item.id);
      return element ? [element] : [];
    });
    const article = document.querySelector<HTMLElement>("[data-article-body]");
    let frame = 0;
    let needsMeasure = true;
    let positions: Array<{ id: string; top: number }> = [];
    let articleStart = 0;
    let articleEnd = 1;
    let lastProgress = -1;
    const measure = () => {
      const scrollY = window.scrollY;
      positions = elements.map((element) => ({ id: element.id, top: element.getBoundingClientRect().top + scrollY }));
      if (article) {
        articleStart = article.getBoundingClientRect().top + scrollY;
        articleEnd = Math.max(articleStart + 1, articleStart + article.offsetHeight - window.innerHeight);
      }
      needsMeasure = false;
    };
    const update = () => {
      frame = 0;
      if (needsMeasure) measure();
      const activationPoint = window.scrollY + window.innerHeight * .35;
      let current = positions[0]?.id ?? "";
      for (const position of positions) {
        if (position.top > activationPoint) break;
        current = position.id;
      }
      if (current) setActiveId((previous) => previous === current ? previous : current);
      if (progressRef.current) {
        const progress = Math.max(0, Math.min(1, (window.scrollY - articleStart) / (articleEnd - articleStart)));
        if (Math.abs(progress - lastProgress) >= .001) {
          progressRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
          lastProgress = progress;
        }
      }
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    const scheduleMeasure = () => { needsMeasure = true; schedule(); };
    const resizeObserver = new ResizeObserver(scheduleMeasure);
    elements.forEach((element) => resizeObserver.observe(element));
    if (article) resizeObserver.observe(article);
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", scheduleMeasure);
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", scheduleMeasure);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [tocItems]);

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  const sectionIndex = Math.max(0, sectionIds.indexOf(activeId));
  const inSection = sectionIds.includes(activeId);
  const activeLabel = inSection ? tocItems.find((item) => item.id === activeId)?.label ?? "" : "짧은 답";
  const panelItems = tocItems.filter((item) => item.id !== "ans");

  return (
    <div className={`${styles.nav}${pastHero ? "" : ` ${styles.navHidden}`}`} data-column-block="toc">
      <span className={styles.progressTrack} aria-hidden="true"><i ref={progressRef} /></span>
      <div className={styles.row}>
        <Link href="/column" className={styles.logo}>{logoTop}&apos;s <i>{logoBottom}</i></Link>
        <span className={styles.divider} aria-hidden="true" />
        <div className={styles.now}>
          {inSection ? <span>{String(sectionIndex + 1).padStart(2, "0")} / {String(sectionIds.length).padStart(2, "0")}</span> : null}
          <b>{activeLabel}</b>
        </div>
        {sectionIds.length ? (
          <div className={styles.dots}>
            {sectionIds.map((id, index) => (
              <button type="button" key={id} aria-label={tocItems.find((item) => item.id === id)?.label ?? id}
                className={index === sectionIndex && inSection ? styles.dotOn : inSection && index < sectionIndex ? styles.dotDone : undefined}
                onClick={() => document.getElementById(id)?.scrollIntoView({ block: "start" })} />
            ))}
          </div>
        ) : null}
        <div className={styles.tocWrap}>
          <button type="button" className={styles.tocButton} aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen((value) => !value)}>
            목차 <ChevronDownIcon aria-hidden="true" />
          </button>
          {open ? (
            <nav className={styles.tocPanel} aria-label="이 글의 목차">
              {panelItems.map((item) => (
                <a href={`#${item.id}`} key={item.id} className={activeId === item.id ? styles.tocActive : undefined}
                  onClick={() => setOpen(false)}>{item.label}</a>
              ))}
            </nav>
          ) : null}
        </div>
        <HomeQuestionTrigger className={styles.askButton} editId="home.latest.ctaButton" label={askLabel} dialogId="column-question-dialog" />
      </div>
    </div>
  );
}
