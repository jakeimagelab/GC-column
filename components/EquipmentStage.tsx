"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, type CSSProperties } from "react";
import { getText, type EquipmentContentItem, type SiteContent } from "@/content/site-content-types";
import { getTreatment, treatmentPageHref } from "@/content/treatments";
import { getTreatmentDetail } from "@/content/treatments/index";
import { renderRichText } from "./EditableRichText";
import styles from "./EquipmentStage.module.css";

// PC (1024px+) equipment stage: docs/mockups/home/10-home-equipment-scroll.html.
// The stage stays pinned while page scroll moves from one machine to the next.

// PC order from the mockup. Items not listed here (added later in the editor) follow in content order.
const DESKTOP_ORDER = ["ulthera-prime", "thermage-flx", "xerf", "titanium", "onda", "oligio", "tuneface", "shurink"];

// Line breaks the mockup uses for the PC text column. Words stay exactly as stored in the content;
// any other text keeps its stored line breaks.
const DESKTOP_LINES: Record<string, string[]> = {
  "고주파에 더 깊은 층 모드를 더한 리프팅": ["고주파에", "더 깊은 층 모드를 더한 리프팅"],
  "고주파와 입체초음파로 리프팅": ["고주파와 입체초음파로 리프팅"],
};

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

export function orderEquipmentForDesktop(items: EquipmentContentItem[]) {
  const rank = (id: string) => {
    const index = DESKTOP_ORDER.indexOf(id);
    return index < 0 ? DESKTOP_ORDER.length : index;
  };
  return items.map((item, index) => ({ item, index })).sort((a, b) => rank(a.item.id) - rank(b.item.id) || a.index - b.index).map(({ item }) => item);
}

function desktopLines(desc: string) {
  const joined = desc.replace(/\s*\n\s*/g, " ").trim();
  return DESKTOP_LINES[joined] ?? desc.split("\n");
}

export function backgroundWord(item: EquipmentContentItem) {
  return item.id.split("-")[0].toUpperCase();
}

// "시술 안내 보기" only for open treatment pages; "관련 칼럼 읽기" only while at
// least one published column covers the treatment (columnTreatments).
export function equipmentLinks(item: EquipmentContentItem, columnTreatments: readonly string[] = []) {
  const treatment = getTreatment(item.id);
  const detailPath = treatment && getTreatmentDetail(treatment.categorySlug, treatment.slug) ? treatmentPageHref(treatment.slug) ?? "" : "";
  const relatedPath = treatment && columnTreatments.includes(treatment.slug) ? `/column?treatment=${encodeURIComponent(treatment.slug)}#column-search-anchor` : "";
  return { detailPath, relatedPath };
}

export function EquipmentStage({ items, content, columnTreatments = [] }: { items: EquipmentContentItem[]; content: SiteContent; columnTreatments?: readonly string[] }) {
  const ordered = useMemo(() => orderEquipmentForDesktop(items), [items]);
  const count = ordered.length;
  const maskPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !count) return;
    const words = Array.from(section.querySelectorAll<SVGSVGElement>("[data-eq-word]"));
    const machines = Array.from(section.querySelectorAll<HTMLElement>("[data-eq-machine]"));
    const texts = Array.from(section.querySelectorAll<HTMLElement>("[data-eq-text]"));
    const buttons = Array.from(section.querySelectorAll<HTMLButtonElement>("[data-eq-button]"));
    const shadow = section.querySelector<HTMLElement>("[data-eq-shadow]");
    const bar = section.querySelector<HTMLElement>("[data-eq-bar]");
    const nav = section.querySelector<HTMLElement>("[data-eq-nav]");
    const number = section.querySelector<HTMLElement>("[data-eq-number]");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    const draw = () => {
      frame = 0;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const step = Math.max(1, (section.offsetHeight - vh) / count);
      const p = -section.getBoundingClientRect().top / step;
      const f = clamp(p - .5, 0, count - 1);
      const k = Math.floor(f);
      // One machine rests in the middle for a moment, then the next one slides in.
      const g = still.matches ? Math.round(f) : k + smooth(clamp((f - k - .24) / .52));
      const gap = vw * .31;
      if (shadow) shadow.style.opacity = String(clamp(1 - Math.abs(g - Math.round(g)) * 6));
      ordered.forEach((_, i) => {
        const d = i - g;
        const a = Math.abs(d);
        const n = Math.min(a, 1);
        const machine = machines[i];
        if (machine) {
          machine.style.transform = `translate(calc(-50% + ${d * gap * (a > 1 ? .94 : 1)}px),${-n * vh * .035}px) scale(${lerp(1, .52, n)})`;
          // Machines that already passed fade out where the text sits.
          machine.style.opacity = String(d < 0 ? clamp(1 - a * 1.05) : a > 1 ? lerp(.42, 0, clamp(a - 1.1)) : lerp(1, .42, n));
          machine.style.zIndex = a < .5 ? "2" : "1";
        }
        const word = words[i];
        if (word) {
          word.style.transform = `translate(calc(-50% + ${d * vw * .86}px),-50%)`;
          word.style.opacity = String(clamp(1 - a * 1.1));
        }
        const text = texts[i];
        if (text) {
          const o = clamp(1 - a * 3);
          text.style.opacity = String(o);
          text.style.transform = `translateY(${d * 46}px)`;
          text.style.visibility = o > .02 ? "visible" : "hidden";
        }
        const button = buttons[i];
        if (button) {
          const on = Math.round(g) === i;
          button.toggleAttribute("data-on", on);
          if (on) button.setAttribute("aria-current", "true");
          else button.removeAttribute("aria-current");
        }
      });
      // Progress line fills up to the right edge of the current name.
      if (bar && nav) {
        const edge = (i: number) => {
          const button = buttons[i];
          return button ? (button.offsetLeft + button.offsetWidth) / Math.max(1, nav.clientWidth) : 0;
        };
        const c = Math.floor(g);
        bar.style.transform = `scaleX(${lerp(edge(c), edge(Math.min(c + 1, count - 1)), g - c)})`;
      }
      if (number) number.textContent = String(Math.round(g) + 1).padStart(2, "0");
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(draw);
    };

    draw();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    still.addEventListener("change", schedule);
    document.fonts?.ready.then(schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      still.removeEventListener("change", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [count, ordered]);

  const goTo = (index: number) => {
    const section = sectionRef.current;
    if (!section) return;
    const step = (section.offsetHeight - window.innerHeight) / count;
    const top = section.getBoundingClientRect().top + window.scrollY + (index + .5) * step;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top, behavior: still ? "auto" : "smooth" });
  };

  return (
    <section ref={sectionRef} className={styles.section} aria-label={getText(content, "home.equipment.title").replaceAll("**", "")} style={{ "--eq-count": count } as CSSProperties}>
      <div className={styles.stage}>
        {ordered.map((item) => {
          const word = backgroundWord(item);
          const maskId = `${maskPrefix}-${item.id}`;
          return (
            <svg className={styles.word} data-eq-word aria-hidden="true" key={item.id}>
              <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
                <rect width="100%" height="100%" fill="#fff" />
                <text x="50%" y="80%">{word}</text>
              </mask>
              <text x="50%" y="80%" fill="none" strokeOpacity=".66" strokeWidth="2.4" mask={`url(#${maskId})`}>{word}</text>
            </svg>
          );
        })}
        <div className={styles.shadow} data-eq-shadow aria-hidden="true" />
        {ordered.map((item) => item.image.src ? (
          // eslint-disable-next-line @next/next/no-img-element -- cut-out PNGs keep their own size; height follows the viewport
          <img className={styles.machine} data-eq-machine src={item.image.src} alt={item.image.alt || item.name} loading="lazy" decoding="async" key={item.id} />
        ) : <span className={styles.machine} data-eq-machine key={item.id} />)}

        <div className={styles.heading}>
          <small>{getText(content, "home.equipment.eyebrow")}</small>
          <h2>{renderRichText(getText(content, "home.equipment.title"))}</h2>
        </div>

        {ordered.map((item) => {
          const { detailPath, relatedPath } = equipmentLinks(item, columnTreatments);
          return (
            <div className={styles.text} data-eq-text key={item.id}>
              <h3>{item.name}</h3>
              <p>{desktopLines(item.desc).map((line, index) => <span className={styles.line} key={index}>{line}</span>)}</p>
              <div>
                {detailPath ? <Link href={detailPath}>시술 안내 보기 →</Link> : null}
                {relatedPath ? <Link href={relatedPath}>관련 칼럼 읽기 →</Link> : null}
              </div>
            </div>
          );
        })}

        <div className={styles.count} aria-hidden="true"><span data-eq-number>01</span><i>/ {String(count).padStart(2, "0")}</i></div>
        <div className={styles.nav} data-eq-nav>
          <div className={styles.bar} data-eq-bar />
          {ordered.map((item, index) => (
            <button type="button" data-eq-button data-t={item.name} aria-label={`${item.name} 보기`} onClick={() => goTo(index)} key={item.id}>{item.name}</button>
          ))}
        </div>
      </div>
    </section>
  );
}
