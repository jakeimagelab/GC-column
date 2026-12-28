"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, type SyntheticEvent } from "react";
import { concernsPage } from "@/content/concerns";
import { concernHeroBootstrap, startConcernHero } from "./concernHeroEntry";
import shared from "./concerns.module.css";
import styles from "./ConcernHero.module.css";

// When the scroll motion runs: the same condition as in ConcernHero.module.css.
// Anywhere else (reduced motion, no scripts, low windows) the CSS shows the end state;
// up to 900px wide it comes in by time, without scrolling (concernHeroEntry.ts).
const MOTION = "(scripting: enabled) and (prefers-reduced-motion: no-preference) and (min-width: 901px) and (min-height: 640px) and (max-aspect-ratio: 43/20)";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const ease = (value: number) => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };

// On wide screens the photo fades in once it is ready (.photo img[data-ready]).
const show = (event: SyntheticEvent<HTMLImageElement>) => { event.currentTarget.dataset.ready = ""; };

// The first screen. On wide screens the photo fills it and moves slowly from its first place to
// `.goal` (both set in the CSS) while the words come in over it and the highlighter
// is drawn. Timing (0 to 1 over the section) is that of
// docs/mockups/concerns/01-skin-concern.html.
export function ConcernHero() {
  const { eyebrow, title, lines, photo } = concernsPage.hero;
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const goal = useRef<HTMLDivElement>(null);

  // After a full page load the inline script below has already started it.
  useLayoutEffect(() => startConcernHero(section.current), []);

  useLayoutEffect(() => {
    const track = section.current, view = stage.current, image = picture.current, end = goal.current;
    if (!track || !view || !image || !end) return;
    const words = [...view.querySelectorAll<HTMLElement>("[data-rise]")];
    const mark = view.querySelector<HTMLElement>("[data-mark]");
    const motion = window.matchMedia(MOTION);
    let geometry = { headerHeight: 0, distance: 1, dx: 0, dy: 0, scale: 1 };
    let frame = 0;

    const draw = () => {
      frame = 0;
      const { headerHeight, distance, dx, dy, scale } = geometry;
      const progress = clamp((headerHeight - track.getBoundingClientRect().top) / distance, 0, 1);
      const t = ease((progress - .05) / .5);
      image.style.transform = `translate(${dx * t}px, ${dy * t}px) scale(${1 + (scale - 1) * t})`;
      words.forEach((element, index) => {
        const shown = ease((progress - .34 - index * .05) / .18);
        element.style.opacity = String(shown);
        element.style.transform = shown < 1 ? `translateY(${(1 - shown) * 24}px)` : "none";
      });
      mark?.style.setProperty("--drawn", String(ease((progress - .66) / .18)));
    };

    const measure = () => {
      image.style.transform = "none";
      const from = image.getBoundingClientRect(), to = end.getBoundingClientRect();
      geometry = {
        headerHeight: parseFloat(getComputedStyle(track).paddingTop) || 0,
        distance: Math.max(1, track.offsetHeight - view.offsetHeight),
        dx: to.left - from.left, dy: to.top - from.top, scale: to.width / from.width,
      };
      draw();
    };

    const request = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const observer = new ResizeObserver(measure);
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      observer.disconnect();
      window.removeEventListener("scroll", request);
    };
    const change = () => {
      stop();
      if (motion.matches) {
        measure();
        observer.observe(view);
        observer.observe(end);
        window.addEventListener("scroll", request, { passive: true });
        return;
      }
      image.style.transform = "";
      for (const element of [...words, ...(mark ? [mark] : [])]) element.removeAttribute("style");
    };

    change();
    motion.addEventListener("change", change);
    return () => {
      stop();
      motion.removeEventListener("change", change);
    };
  }, []);

  return (
    <section className={styles.hero} ref={section} suppressHydrationWarning>
      <div className={styles.stage} ref={stage}>
        <div className={styles.photo}>
          <Image ref={picture} src={photo.src} alt={photo.label} width={photo.width} height={photo.height} preload sizes="(max-width: 600px) 256vw, max(100vw, 150vh)" onLoad={show} onError={show} />
          <div className={styles.goal} ref={goal} aria-hidden="true" />
        </div>
        <div className={`${shared.wrap} ${styles.columns}`}>
          <div className={styles.text}>
            <div className={`${shared.eyebrow} ${styles.eyebrow}`} data-rise="">{eyebrow}</div>
            <h1>{title.map(({ text, strong }) => <span className={shared.line} data-rise="" key={text}>{strong ? <b className={styles.mark} data-mark="">{text}</b> : text}</span>)}</h1>
            <p data-rise="">{lines.map((text) => <span className={shared.line} key={text}>{text}</span>)}</p>
          </div>
        </div>
      </div>
      <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: concernHeroBootstrap }} />
    </section>
  );
}
