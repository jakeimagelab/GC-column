"use client";

import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { TreatmentCompare, TreatmentCompareFigure } from "@/content/treatments/types";
import { useInViewMarks } from "./TreatmentInView";
import styles from "./TreatmentStory.module.css";

type CompareRow = TreatmentCompare["rows"][number];

const MOBILE = "(max-width: 760px)";
const SIZES = "(max-width: 760px) 100vw, 414px";
// Wider screens take this in place of the phone-only edge pictures, so they are not downloaded.
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
// Phones: where each move starts in the pinned stretch, and how long it takes.
const MOVE = .34;
const moveStart = (index: number) => .1 + index * .46;
const ease = (value: number) => {
  const x = Math.min(1, Math.max(0, value));
  return x * x * (3 - 2 * x);
};

// A skin picture: the desktop one, or on phones the one that fits the
// device's place in the phone row.
function Skin({ src, mobile, className }: { src: string; mobile?: string; className?: string }) {
  if (!mobile) return <Image className={className} src={src} alt="" fill sizes={SIZES} />;
  const { props } = getImageProps({ src, alt: "", fill: true, sizes: SIZES });
  const { props: phone } = getImageProps({ src: mobile, alt: "", fill: true, sizes: "100vw" });
  return (
    <picture>
      <source media={MOBILE} srcSet={phone.srcSet} sizes={phone.sizes} />
      {/* eslint-disable-next-line jsx-a11y/alt-text */}
      <img {...props} className={className} />
    </picture>
  );
}

// Phones only: the first and last device's skin, mirrored, filling the space
// beyond the row so no gap shows. Hidden on wider screens.
function EdgeSkin({ figure, className }: { figure: TreatmentCompareFigure; className: string }) {
  const { props } = getImageProps({ src: figure.mobile?.base ?? figure.base, alt: "", width: 930, height: 1190, sizes: "100vw" });
  return (
    <picture>
      <source media={MOBILE} srcSet={props.srcSet} sizes={props.sizes} />
      <img className={className} src={BLANK} alt="" />
    </picture>
  );
}

// COMPARE (docs/mockups/treatments/11-thermage-page.html): three devices on
// the same skin line. Desktop lights the energy from left to right once the
// row is in view. Phones: the scene stays pinned while scrolling down moves
// the devices past one by one (the mockup's "모바일 비교" script); scrolling
// up brings them back. The page's own device comes first. A name button, or a
// sideways swipe, scrolls the page to that device's place.
export function TreatmentCompareFigures({ title, columns, figures, rows, layers, highlight, label, link }: {
  title: ReactNode;
  columns: string[];
  figures: TreatmentCompareFigure[];
  rows: CompareRow[];
  layers: TreatmentCompare["layers"];
  highlight: number;
  label?: string;
  link?: { href: string; label: string };
}) {
  const { listRef, itemRefs, ready, listSeen, seen } = useInViewMarks(figures.length);
  // Indexes of the figures in phone order.
  const sequence = figures.map((figure, index) => ({ place: figure.mobile?.order ?? index, index })).sort((a, b) => a.place - b.place).map(({ index }) => index);
  const [current, setCurrent] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement | null>(null);
  const last = figures.length - 1;

  const reach = (place: number) => {
    const stretch = track.current, box = pin.current;
    if (!stretch || !box) return;
    const room = stretch.offsetHeight - box.offsetHeight;
    const stop = place <= 0 ? .02 : place >= last ? .97 : (moveStart(place - 1) + MOVE + moveStart(place)) / 2;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: window.scrollY + stretch.getBoundingClientRect().top - parseFloat(getComputedStyle(box).top) + room * stop, behavior: still ? "instant" : "smooth" });
  };

  useEffect(() => {
    const stretch = track.current, box = pin.current, row = list.current;
    if (!stretch || !box || !row) return;
    const mobile = window.matchMedia(MOBILE);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // How far the row has moved: 0 at the first device, `last` at the last one.
    const position = () => {
      const room = stretch.offsetHeight - box.offsetHeight;
      const progress = (parseFloat(getComputedStyle(box).top) - stretch.getBoundingClientRect().top) / (room || 1);
      let place = 0;
      for (let step = 0; step < last; step += 1) place += ease((progress - moveStart(step)) / MOVE);
      return place;
    };
    let frame = 0;
    const update = () => {
      frame = 0;
      if (!mobile.matches) {
        row.style.removeProperty("--p");
        return;
      }
      const place = position();
      const near = Math.round(place);
      row.style.setProperty("--p", (still ? near : place).toFixed(4));
      setCurrent(near);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    let startX = 0, startY = 0;
    const touchStart = (event: TouchEvent) => { startX = event.touches[0].clientX; startY = event.touches[0].clientY; };
    const touchEnd = (event: TouchEvent) => {
      if (!mobile.matches) return;
      const dx = event.changedTouches[0].clientX - startX, dy = event.changedTouches[0].clientY - startY;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.6) reach(Math.max(0, Math.min(last, Math.round(position()) + (dx < 0 ? 1 : -1))));
    };
    // Devices still outside the scene are cut off, so the browser would load
    // their pictures only as they slide in; ask for all of them one screen early.
    const near = new IntersectionObserver((entries) => {
      if (!mobile.matches || !entries.some((entry) => entry.isIntersecting)) return;
      near.disconnect();
      box.querySelectorAll("img").forEach((image) => { image.loading = "eager"; });
    }, { rootMargin: "100% 0px" });
    near.observe(stretch);
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    mobile.addEventListener("change", onScroll);
    box.addEventListener("touchstart", touchStart, { passive: true });
    box.addEventListener("touchend", touchEnd, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      near.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      mobile.removeEventListener("change", onScroll);
      box.removeEventListener("touchstart", touchStart);
      box.removeEventListener("touchend", touchEnd);
      row.style.removeProperty("--p");
    };
    // reach reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last]);

  return (
    <section className={`${styles.story} ${styles.cmp}`} aria-labelledby="compare-title">
      <div className={styles.wrap}>
        <p className={styles.label}>COMPARE</p>
        <h2 className={styles.title} id="compare-title">{title}</h2>
        {/* Phones: the pinned stretch and scene. Plain boxes on wider screens. */}
        <div ref={track} className={styles.ctk}>
          <div ref={pin} className={styles.cpin}>
            {/* Phones only: the device names, in phone order. Hidden on wider screens. */}
            <div className={styles.ct} role="group" aria-label="장비 고르기">
              {sequence.map((index, place) => (
                <button key={figures[index].device.src} type="button" style={{ "--b": figures[index].color } as CSSProperties} aria-pressed={place === current} onClick={() => reach(place)}>
                  {columns[index + 1]}
                </button>
              ))}
            </div>
            <ul ref={(node) => { listRef.current = node; list.current = node; }} className={styles.cps} aria-label={label} data-go={!ready || listSeen ? "" : undefined}>
              {/* In phone order; wider screens put them back with --i. */}
              {sequence.map((index, place) => {
                const figure = figures[index];
                const me = index + 1 === highlight;
                return (
                  <li
                    key={figure.device.src}
                    ref={(node) => { itemRefs.current[index] = node; }}
                    className={`${styles.cpi} ${me ? styles.me : ""}`}
                    style={{ "--b": figure.color, "--i": index } as CSSProperties}
                    data-go={!ready || seen[index] ? "" : undefined}
                    data-first={index === 0 ? "" : undefined}
                    data-cur={place === current ? "" : undefined}
                  >
                    <div className={styles.cf}>
                      <Skin className={styles.ba} src={figure.base} mobile={figure.mobile?.base} />
                      <Skin className={styles.fx} src={figure.fx} mobile={figure.mobile?.fx} />
                      <i className={styles.sh} />
                      <Image className={styles.dv} src={figure.device.src} alt={figure.device.alt} width={figure.device.width} height={figure.device.height} sizes="(max-width: 760px) 30vw, 120px" />
                      {layers?.length ? (
                        <ul className={styles.lay} aria-hidden="true">
                          {layers.map((layer) => <li key={layer.label} style={{ "--top": layer.top, "--mtop": layer.mobileTop ?? layer.top } as CSSProperties}>{layer.label}</li>)}
                        </ul>
                      ) : null}
                    </div>
                    {place === 0 ? <EdgeSkin figure={figure} className={`${styles.cap} ${styles.capStart}`} /> : null}
                    {place === last ? <EdgeSkin figure={figure} className={`${styles.cap} ${styles.capEnd}`} /> : null}
                    <h3>{columns[index + 1]}</h3>
                    <dl>
                      {rows.map((row) => (
                        <div key={row.label}>
                          <dt>{row.label}</dt>
                          <dd className={row.strong ? styles.k : undefined}>{row.values[index]}</dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                );
              })}
            </ul>
            {layers?.length ? (
              // Phones only: the layer names stay at the left edge while the
              // devices pass. Hidden on wider screens.
              <div className={styles.mlw} aria-hidden="true">
                <ul className={styles.lay}>
                  {layers.map((layer) => <li key={layer.label} style={{ "--top": layer.top } as CSSProperties}>{layer.label}</li>)}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
        {link ? <Link className={styles.more} href={link.href}>{link.label}</Link> : null}
      </div>
    </section>
  );
}
