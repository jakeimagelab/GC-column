"use client";

import Image from "next/image";
import { Fragment, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { montserratMedium } from "@/app/fonts";
import type { TreatmentTipZoom as TipZoom } from "@/content/treatments/types";
import styles from "./TreatmentStory.module.css";

const MOBILE = "(max-width: 760px)";
// The photo is laid out at 960 x 720 and scaled to cover the frame; only 708
// of its 720px height is used, as in the mockup.
const PHOTO_W = 960;
const PHOTO_H = 720;
const COVER_H = 708;

function Lines({ text }: { text: string }) {
  return text.split("\n").map((line, index, lines) => <Fragment key={`${line}-${index}`}>{line}{index < lines.length - 1 ? <br /> : null}</Fragment>);
}

const clamp = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));

// HANDPIECE · TIPS (docs/mockups/treatments/11-thermage-page.html, last script).
// The section is pinned while one photo zooms from the whole face to the eye
// area (EX, EY end up in the middle of the frame). Past `switchAt` the total
// tip gives way to the eye tip and the bar moves from pink to green.
// Desktop pins the whole section (290vh); phones pin only the photo and the
// tip below it (230vh). Reduced motion: no pinning, no zoom, both tips shown.
export function TreatmentTipZoom({ title, intro, zoom, children }: {
  title: ReactNode;
  intro?: string;
  zoom: TipZoom;
  children?: ReactNode;
}) {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const mobileTrack = useRef<HTMLDivElement>(null);
  const mobilePin = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = section.current;
    const box = frame.current;
    const photo = stage.current;
    if (!root || !box || !photo || !track.current || !pin.current || !mobileTrack.current || !mobilePin.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const mobile = window.matchMedia(MOBILE);
    const { x: EX, y: EY } = zoom.eye;
    let k = 1, ox = 0, oy = 0, cx = 0, cy = 0, z = zoom.scale.desktop;
    let frameId = 0;

    const go = () => {
      frameId = 0;
      const onPhone = mobile.matches;
      const host = onPhone ? mobileTrack.current! : track.current!;
      const pinned = onPhone ? mobilePin.current! : pin.current!;
      const rect = host.getBoundingClientRect();
      const top = onPhone ? parseFloat(getComputedStyle(pinned).top) || 0 : 0;
      const q = (top - rect.top) / (rect.height - pinned.offsetHeight);
      let p = clamp(q, .14, .76);
      p = p * p * (3 - 2 * p);
      const m = Math.pow(z, p);
      photo.style.transform = `scale(${k}) translate(${-ox}px,${-oy}px) translate(${cx}px,${cy}px) scale(${m}) translate(${-cx}px,${-cy}px)`;
      if (p > zoom.switchAt) root.setAttribute("data-eye", "");
      else root.removeAttribute("data-eye");
    };
    const lay = () => {
      const W = box.clientWidth;
      const H = box.clientHeight;
      k = Math.max(W / PHOTO_W, H / COVER_H);
      ox = (PHOTO_W - W / k) * .32;
      oy = (PHOTO_H - H / k) * .12;
      z = mobile.matches ? zoom.scale.mobile : zoom.scale.desktop;
      const x1 = Math.max(0, EX - W / k / z / 2);
      const y1 = Math.max(0, EY - H / k / z / 2);
      cx = (x1 * z - ox) / (z - 1);
      cy = (y1 * z - oy) / (z - 1);
      go();
    };
    const onScroll = () => { if (!frameId) frameId = requestAnimationFrame(go); };

    box.setAttribute("data-ready", "");
    lay();
    const resize = new ResizeObserver(lay);
    resize.observe(box);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", lay);
    mobile.addEventListener("change", lay);
    return () => {
      cancelAnimationFrame(frameId);
      resize.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", lay);
      mobile.removeEventListener("change", lay);
      box.removeAttribute("data-ready");
      photo.style.transform = "";
      root.removeAttribute("data-eye");
    };
  }, [zoom]);

  const [first, second] = zoom.tips;
  const colors = { "--c1": first.color, "--c2": second.color } as CSSProperties;

  return (
    <section ref={section} className={`${styles.story} ${styles.tp}`} style={colors} aria-labelledby="device-title">
      <div ref={track} className={styles.tk}>
        <div ref={pin} className={styles.tpin}>
          <div className={`${styles.wrap} ${styles.tw}`}>
            <div className={styles.tx1}>
              <p className={styles.label}>HANDPIECE · TIPS</p>
              <h2 className={styles.title} id="device-title">{title}</h2>
              {intro ? <p className={styles.sub}><Lines text={intro} /></p> : null}
            </div>
            {/* Phones: the photo and the tip below it are pinned together.
                Desktop: these two wrappers are display: contents. */}
            <div ref={mobileTrack} className={styles.tms}>
              <div ref={mobilePin} className={styles.tmp}>
                <div ref={frame} className={styles.fz} role="img" aria-label={zoom.label}>
                  <div ref={stage} className={styles.fs}>
                    <Image
                      src={zoom.image.src}
                      alt=""
                      width={zoom.image.width}
                      height={zoom.image.height}
                      // Drawn at up to 2.35x (desktop) or 1.95x (phones) of the covered frame.
                      sizes="(max-width: 760px) 260vw, 1980px"
                    />
                  </div>
                </div>
                <div className={styles.tin}>
                  <div className={styles.tb} aria-hidden="true"><i /></div>
                  {zoom.tips.map((tip, index) => (
                    <article key={tip.name} className={index === 0 ? styles.a1 : styles.a2}>
                      <Image className={styles.tipImg} src={tip.image} alt={`정품 ${tip.name} ${tip.size}`} width={205} height={185} sizes="(max-width: 760px) 25vw, 112px" />
                      <div>
                        <h3>{tip.name}<em className={montserratMedium.className}>{tip.size}</em></h3>
                        <p><Lines text={tip.desc} /></p>
                        {tip.areas.map((area) => <span key={area} className={styles.chip}>{area}</span>)}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {children}
    </section>
  );
}
