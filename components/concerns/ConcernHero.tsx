"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, type ReactNode, type SyntheticEvent } from "react";
import { concernsPage } from "@/content/concerns";
import shared from "./concerns.module.css";
import styles from "./ConcernHero.module.css";

// When the scroll motion runs: the same condition as in ConcernHero.module.css.
// Anywhere else (reduced motion, no scripts, low windows) the CSS shows the end state.
const MOTION = "(scripting: enabled) and (prefers-reduced-motion: no-preference) and (((min-width: 901px) and (min-height: 640px)) or ((max-width: 900px) and (max-aspect-ratio: 5/6)))";
const WIDE = "(min-width: 901px)";

type Box = { x: number; y: number; width: number; height: number };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const ease = (value: number) => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };

// The photo fades in once it is ready (.photo img[data-ready]).
const show = (event: SyntheticEvent<HTMLImageElement>) => { event.currentTarget.dataset.ready = ""; };

// The first screen: one photo fills it, then moves to its place while the words
// come in and the highlighter is drawn. Steps and timing (0 to 1 over the section)
// are those of docs/mockups/concerns/01-skin-concern.html.
export function ConcernHero({ word }: { word: ReactNode }) {
  const { eyebrow, title, lines, photo } = concernsPage.hero;
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const cover = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const track = section.current, view = stage.current, image = picture.current, panel = cover.current, place = slot.current;
    if (!track || !view || !image || !panel || !place) return;
    const words = [...view.querySelectorAll<HTMLElement>("[data-rise]")];
    const mark = view.querySelector<HTMLElement>("[data-mark]");
    const motion = window.matchMedia(MOTION), wide = window.matchMedia(WIDE);
    const ratio = photo.width / photo.height;
    let geometry = { headerHeight: 0, distance: 1, dx: 0, dy: 0, scale: 1, wide: true };
    let frame = 0;

    const draw = () => {
      frame = 0;
      const { headerHeight, distance, dx, dy, scale } = geometry;
      const progress = clamp((headerHeight - track.getBoundingClientRect().top) / distance, 0, 1);
      const t = ease((progress - .08) / .42);
      image.style.transform = `translate(${dx * t}px, ${dy * t}px) scale(${1 + (scale - 1) * t})`;
      panel.style.transform = geometry.wide ? `translateX(${(t - 1) * 100}%)` : `translateY(${(1 - t) * 100}%)`;
      words.forEach((element, index) => {
        const shown = ease((progress - .4 - index * .035) / .14);
        element.style.opacity = String(shown);
        element.style.transform = shown < 1 ? `translateY(${(1 - shown) * 26}px)` : "none";
      });
      mark?.style.setProperty("--drawn", String(ease((progress - .62) / .14)));
    };

    const measure = () => {
      if (!motion.matches) return;
      const { left, top, width, height } = view.getBoundingClientRect();
      const target = place.getBoundingClientRect();
      const end: Box = wide.matches
        ? { x: target.left - left, y: 0, width: width - (target.left - left), height }
        : { x: 0, y: 0, width, height: target.bottom - top };
      const photoWidth = Math.max(width, height * ratio), photoHeight = photoWidth / ratio;
      const scale = Math.max(end.width / photoWidth, end.height / photoHeight);
      // Where the photo's corner is when it fills a box around the face.
      const corner = (box: Box, size: number) => ({
        x: clamp(box.x + box.width / 2 - photo.focus.x * photoWidth * size, box.x + box.width - photoWidth * size, box.x),
        y: clamp(box.y + box.height / 2 - photo.focus.y * photoHeight * size, box.y + box.height - photoHeight * size, box.y),
      });
      const from = corner({ x: 0, y: 0, width, height }, 1), to = corner(end, scale);
      geometry = {
        headerHeight: parseFloat(getComputedStyle(track).paddingTop) || 0,
        distance: Math.max(1, track.offsetHeight - height),
        dx: to.x - from.x, dy: to.y - from.y, scale, wide: wide.matches,
      };
      // One pixel over the photo's edge, so that no gap opens between them.
      Object.assign(panel.style, wide.matches
        ? { top: "0px", width: `${end.x + 1}px`, height: "100%" }
        : { top: `${end.height - 1}px`, width: "100%", height: `${height - end.height + 1}px` });
      draw();
    };

    const request = () => { if (!frame && motion.matches) frame = requestAnimationFrame(draw); };
    const change = () => {
      if (motion.matches) { measure(); return; }
      for (const element of [image, panel, ...words, ...(mark ? [mark] : [])]) element.removeAttribute("style");
      image.style.color = "transparent";
    };

    change();
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    observer.observe(place);
    window.addEventListener("scroll", request, { passive: true });
    motion.addEventListener("change", change);
    wide.addEventListener("change", measure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", request);
      motion.removeEventListener("change", change);
      wide.removeEventListener("change", measure);
    };
  }, [photo]);

  return (
    <section className={styles.hero} ref={section}>
      <div className={styles.stage} ref={stage}>
        <div className={styles.photo}>
          <Image ref={picture} src={photo.src} alt={photo.label} width={photo.width} height={photo.height} preload sizes="max(100vw, 150vh)" onLoad={show} onError={show} />
        </div>
        <div className={styles.cover} ref={cover} aria-hidden="true" />
        <div className={`${shared.wrap} ${styles.columns}`}>
          <div className={styles.text}>
            <div className={styles.word} data-rise="">{word}</div>
            <div className={`${shared.eyebrow} ${styles.eyebrow}`} data-rise="">{eyebrow}</div>
            <h1>{title.map(({ text, strong }) => <span className={shared.line} data-rise="" key={text}>{strong ? <b className={styles.mark} data-mark="">{text}</b> : text}</span>)}</h1>
            <p data-rise="">{lines.map((text) => <span className={shared.line} key={text}>{text}</span>)}</p>
          </div>
          <div className={styles.slot} ref={slot} />
        </div>
      </div>
    </section>
  );
}
