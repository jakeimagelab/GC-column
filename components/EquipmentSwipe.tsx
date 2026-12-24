"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, type CSSProperties } from "react";
import { getText, type EquipmentContentItem, type SiteContent } from "@/content/site-content-types";
import { renderRichText } from "./EditableRichText";
import { backgroundWord, equipmentLinks, orderEquipmentForDesktop } from "./EquipmentStage";
import styles from "./EquipmentSwipe.module.css";

// Below 1024px: the PC equipment stage (EquipmentStage) as a sideways swipe.
// Same order, outline words, names, descriptions and links; one machine per
// screen, the name tabs below follow the swipe.

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

export function EquipmentSwipe({ items, content, id, columnTreatments = [] }: { items: EquipmentContentItem[]; content: SiteContent; id?: string; columnTreatments?: readonly string[] }) {
  const ordered = useMemo(() => orderEquipmentForDesktop(items), [items]);
  const count = ordered.length;
  const maskPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const trackRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const nav = navRef.current;
    if (!track || !nav || !count) return;
    const slides = Array.from(track.querySelectorAll<HTMLElement>("[data-eq-slide]"));
    const buttons = Array.from(nav.querySelectorAll<HTMLButtonElement>("[data-eq-button]"));
    const inner = nav.firstElementChild as HTMLElement | null;
    const bar = nav.querySelector<HTMLElement>("[data-eq-bar]");
    const number = track.parentElement?.querySelector<HTMLElement>("[data-eq-number]");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let current = -1;

    const draw = () => {
      frame = 0;
      const width = track.clientWidth || 1;
      const p = clamp(track.scrollLeft / width, 0, count - 1);
      slides.forEach((slide, i) => {
        const d = i - p;
        const n = Math.min(Math.abs(d), 1);
        const machine = slide.querySelector<HTMLElement>("[data-eq-machine]");
        const word = slide.querySelector<SVGSVGElement>("[data-eq-word]");
        if (machine) {
          machine.style.transform = still.matches ? "" : `scale(${lerp(1, .8, n)})`;
          machine.style.opacity = still.matches ? "" : String(lerp(1, .35, n));
        }
        if (word) {
          // The word trails the swipe a little, as on PC.
          word.style.transform = still.matches ? "" : `translateX(${-d * width * .35}px)`;
          word.style.opacity = still.matches ? "" : String(clamp(1 - n * 1.2));
        }
      });
      // Progress line fills up to the right edge of the current name.
      if (bar && inner) {
        const edge = (i: number) => {
          const button = buttons[i];
          return button ? (button.offsetLeft + button.offsetWidth) / Math.max(1, inner.offsetWidth) : 0;
        };
        const c = Math.floor(p);
        bar.style.transform = `scaleX(${lerp(edge(c), edge(Math.min(c + 1, count - 1)), p - c)})`;
      }
      const index = Math.round(p);
      if (index === current) return;
      current = index;
      if (number) number.textContent = String(index + 1).padStart(2, "0");
      buttons.forEach((button, i) => {
        button.toggleAttribute("data-on", i === index);
        if (i === index) button.setAttribute("aria-current", "true");
        else button.removeAttribute("aria-current");
      });
      // Keep the current name in view when the tabs are wider than the screen.
      const button = buttons[index];
      if (button && nav.scrollWidth > nav.clientWidth) {
        nav.scrollTo({ left: button.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2, behavior: still.matches ? "auto" : "smooth" });
      }
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(draw);
    };

    draw();
    track.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    still.addEventListener("change", schedule);
    document.fonts?.ready.then(schedule);
    return () => {
      track.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      still.removeEventListener("change", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [count, ordered]);

  const goTo = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left: index * track.clientWidth, behavior: still ? "auto" : "smooth" });
  };

  return (
    <section id={id} className={styles.section} aria-label={getText(content, "home.equipment.title").replaceAll("**", "")} style={{ "--eq-count": count } as CSSProperties}>
      <div className={styles.head}>
        <div>
          <small>{getText(content, "home.equipment.eyebrow")}</small>
          <h2>{renderRichText(getText(content, "home.equipment.title"))}</h2>
        </div>
        <div className={styles.count} aria-hidden="true"><span data-eq-number>01</span><i>/ {String(count).padStart(2, "0")}</i></div>
      </div>

      <div className={styles.track} ref={trackRef}>
        {ordered.map((item, index) => {
          const word = backgroundWord(item);
          const maskId = `${maskPrefix}-${item.id}`;
          const { detailPath, relatedPath } = equipmentLinks(item, columnTreatments);
          return (
            <article className={styles.slide} data-eq-slide aria-label={`${index + 1} / ${count}`} key={item.id}>
              <div className={styles.figure}>
                <svg className={styles.word} data-eq-word aria-hidden="true">
                  <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
                    <rect width="100%" height="100%" fill="#fff" />
                    <text x="50%" y="80%">{word}</text>
                  </mask>
                  <text x="50%" y="80%" fill="none" strokeOpacity=".66" strokeWidth="2" mask={`url(#${maskId})`}>{word}</text>
                </svg>
                <span className={styles.shadow} aria-hidden="true" />
                <span className={styles.machine} data-eq-machine>
                  {item.image.src ? <Image src={item.image.src} alt={item.image.alt || item.name} fill sizes="(max-width: 760px) 70vw, 360px" /> : null}
                </span>
              </div>
              <div className={styles.text}>
                <h3>{item.name}</h3>
                <p>{item.desc}</p>
                {detailPath || relatedPath ? (
                  <div>
                    {detailPath ? <Link href={detailPath}>시술 안내 보기 →</Link> : null}
                    {relatedPath ? <Link href={relatedPath}>관련 칼럼 읽기 →</Link> : null}
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>

      <div className={styles.nav} ref={navRef}>
        <div className={styles.navInner}>
          <div className={styles.bar} data-eq-bar />
          {ordered.map((item, index) => (
            <button type="button" data-eq-button data-t={item.name} aria-label={`${item.name} 보기`} onClick={() => goTo(index)} key={item.id}>{item.name}</button>
          ))}
        </div>
      </div>
    </section>
  );
}
