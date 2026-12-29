"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { TreatmentOpeningScene } from "@/content/treatments/types";
import styles from "./TreatmentScenes.module.css";
import story from "./TreatmentStory.module.css";

const MOBILE = "(max-width: 760px)";

// The opening of the shared treatment scenes (docs/mockups/treatments/14 to 18,
// the first part of their script): the background and the device stay while the
// texts change from the hero to AT A GLANCE to IN NUMBERS. 티타늄 also changes
// its pictures: model, device, handpieces. Scrolling back reverses it. The
// scene is laid out above the site's bottom bar (.scStage, from the small
// viewport, so the address bar does not move it). Reduced motion: the same
// states, without the moves between them.
export function TreatmentSceneOpening({ background, hero, glance, scene, device, color, dark = false }: {
  background: ReactNode;
  hero: ReactNode;
  glance: ReactNode;
  scene: TreatmentOpeningScene;
  device: { src: string; alt: string; width: number; height: number };
  // The hero's ground colour, seen above its picture on phones.
  color: string;
  dark?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLElement>(null);
  const second = useRef<HTMLElement>(null);
  const machine = useRef<HTMLDivElement>(null);
  const model = useRef<HTMLImageElement>(null);
  const last = useRef<HTMLImageElement>(null);
  const { numbers, people, closing } = scene;

  useLayoutEffect(() => {
    const w = track.current, h = pin.current, sg = stage.current, cp = copy.current;
    const x1 = first.current, x2 = second.current, vs = machine.current, md = model.current, tr = last.current;
    if (!w || !h || !sg || !cp || !x1 || !x2 || !vs) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mq = window.matchMedia(MOBILE);
    let frame = 0;
    const show = (el: HTMLElement, opacity: number) => {
      el.style.opacity = String(opacity);
      el.style.visibility = opacity < .02 ? "hidden" : "visible";
    };

    const go = () => {
      frame = 0;
      const p = -w.getBoundingClientRect().top / (w.offsetHeight - h.offsetHeight || 1);
      const st = (from: number, to: number) => {
        const t = Math.min(1, Math.max(0, (p - from) / (to - from)));
        return reduced ? (t >= .5 ? 1 : 0) : t * t * (3 - 2 * t);
      };
      const m = mq.matches;
      const a = 1 - st(.06, .2), b = st(.17, .31), c = 1 - st(.52, .64), d = st(.6, .74), g = st(.08, .28);
      const move = (el: HTMLElement, y: number) => { el.style.transform = m ? `translateY(${y}px)` : `translateY(calc(-50% + ${y + 20}px))`; };
      show(cp, a);
      cp.style.transform = `translateY(${-30 * (1 - a)}px)`;
      show(x1, b * c);
      move(x1, (1 - b) * 30 - (1 - c) * 30);
      show(x2, d);
      move(x2, (1 - d) * 30);
      if (m) {
        // The pictures follow the end of the text above them.
        const H = sg.clientHeight;
        const B = cp.offsetTop + cp.offsetHeight;
        const t1 = x1.offsetTop + x1.offsetHeight, t2 = x2.offsetTop + x2.offsetHeight;
        const T = B + (t1 - B) * st(.12, .3) + (t2 - t1) * st(.58, .74);
        vs.style.transform = `translateY(${Math.max(H * .44, T + 16)}px)`;
        if (md) md.style.transform = `translate(-50%,${B + 6}px)`;
        // The handpieces' cut ends stay below the pinned scene, however tall it is.
        if (tr) tr.style.transform = `translate(-50%,${Math.max(t2 + 14, h.clientHeight - tr.offsetHeight * .96) + (1 - d) * 40}px)`;
      } else {
        vs.style.transform = md ? `translateX(${(1 - g) * Math.min(window.innerWidth * .135, 205)}px) scale(${.6 + .4 * g})` : `scale(${1 + .05 * d})`;
        if (md) md.style.transform = `translateX(${-24 * g}px)`;
        if (tr) tr.style.transform = `translate(${(1 - d) * 70}px,${(1 - d) * 20}px)`;
      }
      if (md) {
        md.style.opacity = String(1 - g);
        md.style.visibility = g > .98 ? "hidden" : "";
        vs.style.opacity = String((m ? g : 1) * (tr ? 1 - st(.55, .68) : 1));
      }
      if (tr) tr.style.opacity = String(d);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(go); };

    go();
    const resize = new ResizeObserver(onScroll);
    for (const el of [h, sg, cp, x1, x2, tr]) if (el) resize.observe(el);
    tr?.addEventListener("load", onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    mq.addEventListener("change", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      tr?.removeEventListener("load", onScroll);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      mq.removeEventListener("change", onScroll);
      for (const el of [cp, x1, x2, vs, md, tr]) for (const name of ["opacity", "visibility", "transform"]) el?.style.removeProperty(name);
    };
  }, []);

  return (
    <div className={`${story.story} ${styles.scOpening}${dark ? ` ${styles.scDark}` : ""}`}>
      <div ref={track} className={styles.scOpeningTrack} data-switcher-hide={dark ? "" : undefined}>
        <div ref={pin} className={styles.scOpeningPin} style={{ backgroundColor: color }}>
          <div className={styles.scBackground} aria-hidden="true">{background}</div>
          <div ref={stage} className={styles.scStage}>
            <div className={styles.scFrame}>
              <div ref={copy} className={styles.scCopy}>{hero}</div>
              <div ref={machine} className={`${styles.scDevice}${people ? ` ${styles.scDeviceLater}` : ""}`}>
                <Image src={device.src} alt={device.alt} width={device.width} height={device.height} sizes="(max-width: 760px) 30vh, 40vh" preload={!people} />
              </div>
            </div>
            {people ? <Image ref={model} className={styles.scPeople} src={people.src} alt={people.alt} width={people.width} height={people.height} sizes="(max-width: 760px) min(84vw, 60vh), min(60vh, 555px)" preload /> : null}
            {closing ? <Image ref={last} className={styles.scClosing} src={closing.src} alt={closing.alt} width={closing.width} height={closing.height} sizes="(max-width: 760px) min(96vw, 70vh), min(47vw, 760px)" /> : null}
            <div className={styles.scTexts}>
              <section ref={first} className={`${styles.scText} ${styles.scGlance}`} aria-labelledby="glance-title">{glance}</section>
              <section ref={second} className={`${styles.scText} ${styles.scNumbers}`} aria-labelledby="numbers-title">
                <p className={story.label}>IN NUMBERS</p>
                <p className={numbers.values.length > 1 ? styles.scFigures : styles.scFigure}>{numbers.values.map((value) => <span key={value}>{value}</span>)}<em>{numbers.unit}</em></p>
                <h2 className={story.title} id="numbers-title"><b>{numbers.title}</b></h2>
                <dl>{numbers.items.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
