"use client";

import Image from "next/image";
import { Fragment, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { montserratMedium } from "@/app/fonts";
import type { TreatmentMechanismScreen, TreatmentScreenStep } from "@/content/treatments/types";
import styles from "./TreatmentStory.module.css";

const MOBILE = "(max-width: 760px)";
// Height of the device picture that is framed at the start (its shadow left out).
const FIT_H = 1515;
// The site's quick menu on the right edge of wide screens (FloatingQuickMenu
// .menu, 96px wide above 1024px) and the gap the layer names keep from it.
const RAIL = 96 + 16;
const GLOW = "tx-screen-glow";

const clamp = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));
const ease = (x: number) => x * x * (3 - 2 * x);

// Rays from a band at the top of the drawing to one focus point.
function Rays({ from, to, step, x, y }: { from: number; to: number; step: number; x: number; y: number }) {
  const paths = [];
  for (let start = from; start <= to; start += step) paths.push(<path key={start} d={`M${start} 38L${x} ${y}`} />);
  return <g className={styles.ry}>{paths}</g>;
}

// Focus points of step 4, as drawn in the mockup: seven at 4.5mm (the middle
// one is step 3's point) and six at 3.0mm, 68 units apart before narrowing.
const DEEP = [-3, -2, -1, 1, 2, 3].map((o) => ({ o, x: 420 + o * 68, y: 454, spread: 42, step: 14, d: (o + 4) * .09 }));
const SHALLOW = [-2.5, -1.5, -.5, .5, 1.5, 2.5].map((o) => ({ o, x: 420 + o * 68, y: 313, spread: 33, step: 11, d: .79 + (o + 2.5) * .09 }));
const ARCS = ["M335.4 63Q420 95 504.6 63", "M349.8 130Q420 156 490.2 130", "M364.2 196Q420 217 475.8 196", "M378.6 263Q420 278 461.4 263", "M393.0 329Q420 339 447.0 329", "M405.6 387Q420 393 434.4 387"];

// HOW IT WORKS (docs/mockups/treatments/12-ulthera-page.html, last script).
// Pinned for 560vh: the bright room and the whole device, then into the
// device's monitor until the skin picture fills the screen; the card with the
// four steps comes in (left on wide screens, from below on phones) and the
// steps follow the scroll. Scrolling back reverses everything. Values change
// in requestAnimationFrame, not in React state. Reduced motion: no pinning
// or zoom; the skin picture, every label and all steps are shown at once.
export function TreatmentScreenScroll({ title, steps, screen }: {
  title: ReactNode;
  steps: TreatmentScreenStep[];
  screen: TreatmentMechanismScreen;
}) {
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLElement>(null);
  const device = useRef<HTMLDivElement>(null);
  const monitor = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const heading = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const a = track.current, hp = pin.current, v = view.current, bx = room.current, d = device.current, sc = monitor.current;
    const ov = overlay.current, w = wrap.current, cb = card.current, hh = heading.current, sg = bars.current, hs = list.current;
    if (!a || !hp || !v || !bx || !d || !sc || !ov || !w || !cb || !hh || !sg || !hs) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mq = window.matchMedia(MOBILE);
    const items = [...hs.children] as HTMLElement[];
    const marks = [...sg.children] as HTMLElement[];
    const { monitor: box, device: picture } = screen;
    const MX = box.x + box.width / 2;
    const MY = box.y + box.height / 2;
    let frameId = 0;
    let shown = -1;

    const mark = (el: Element, name: string, on: boolean) => { if (on) el.setAttribute(name, ""); else el.removeAttribute(name); };
    const act = (n: number) => {
      if (n === shown) return;
      shown = n;
      items.forEach((item, index) => mark(item, "data-on", reduced || index === n));
      marks.forEach((item, index) => mark(item, "data-on", index === n));
    };

    const go = () => {
      frameId = 0;
      const rect = a.getBoundingClientRect();
      const q = -rect.top / (rect.height - innerHeight);
      const m = mq.matches;
      const W = reduced ? v.clientWidth : hp.clientWidth;
      const VH = reduced ? v.clientHeight : hp.clientHeight;
      // The site's fixed bottom bar (up to 1024px) is kept clear of the device.
      const bar = parseFloat(getComputedStyle(hp).getPropertyValue("--tx-bar")) || 0;
      // On phones the skin fills the part below the site's fixed header.
      const T = reduced ? 0 : parseFloat(getComputedStyle(hp).getPropertyValue("--tx-head")) || 0;
      const z = reduced ? 1 : ease(clamp(q, .04, .38));
      const e = reduced ? 1 : ease(clamp(q, .41, .49));
      const H = reduced ? VH : VH - (m ? cb.offsetHeight * e : 0);
      const bottom = Math.min(VH * (m ? .93 : .94), VH - bar - 3);
      const headingEnd = m ? hh.offsetTop + hh.offsetHeight + 12 : 0;
      const s0 = m
        ? Math.min(VH * .62 / FIT_H, W * .86 / picture.width, (bottom - headingEnd) / picture.height)
        : VH * .8 / FIT_H;
      const s1 = Math.max((H - T) / box.height, W / box.width) * 1.05;
      const s = s0 * Math.pow(s1 / s0, z);
      const k = (s - s0) / (s1 - s0);
      const x0 = m ? W * .5 : W * .64;
      const y0 = bottom - (picture.height - MY) * s0;
      const px = x0 + (W / 2 - x0) * k;
      const py = y0 + ((H + T) / 2 - y0) * k;
      if (!reduced) v.style.height = `${H}px`;
      d.style.transform = `translate(${px - MX * s}px,${py - MY * s}px) scale(${s})`;
      bx.style.transformOrigin = `${x0 / W * 100}% ${y0 / VH * 100}%`;
      bx.style.transform = `scale(${1 + k * 1.2})`;
      sc.style.opacity = String(clamp(z, .55, .86));
      ov.style.top = `${(H + T) / 2 - box.height / 2 * s1}px`;
      ov.style.height = `${box.height * s1}px`;
      const wl = w.offsetLeft;
      const cr = wl + 400;
      const wr = Math.min(wl + w.offsetWidth, innerWidth > 1024 ? W - RAIL : W);
      const flat = m;
      ov.style.setProperty("--cx", `${flat ? W / 2 : (cr + wr) / 2}px`);
      ov.style.setProperty("--lx", `${flat ? 0 : cr}px`);
      ov.style.setProperty("--rx", `${flat ? 0 : W - wr}px`);
      const R = flat ? W : wr - cr;
      const u = box.height * s1 / 600;
      ov.style.setProperty("--sx", String(Math.min(0, (R - (flat ? 56 : 130)) / (6 * u) - 68)));
      if (!reduced) {
        hh.style.opacity = String(Math.max(1 - clamp(z, .22, .42), m ? 0 : e));
        cb.style.opacity = String(m ? 1 : e);
        cb.style.transform = m ? `translateY(${(1 - e) * 100}%)` : `translateX(${(e - 1) * 46}px)`;
        hs.style.opacity = sg.style.opacity = String(clamp(e, .5, 1));
      }
      const n = reduced ? 3 : q < .58 ? 0 : q < .71 ? 1 : q < .84 ? 2 : 3;
      act(n);
      mark(v, "data-see", e > .98);
      mark(v, "data-s2", n > 0);
      mark(v, "data-s3", n > 1);
      mark(v, "data-s4", n > 2);
    };
    const onScroll = () => { if (!frameId) frameId = requestAnimationFrame(go); };
    const onResize = () => { shown = -1; onScroll(); };

    v.setAttribute("data-ready", "");
    go();
    const resize = new ResizeObserver(onResize);
    resize.observe(hp);
    if (!reduced) window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    mq.addEventListener("change", onResize);
    return () => {
      cancelAnimationFrame(frameId);
      resize.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      mq.removeEventListener("change", onResize);
      v.removeAttribute("data-ready");
      // Only what this effect set; React keeps its own inline styles.
      v.style.height = d.style.transform = bx.style.transform = bx.style.transformOrigin = sc.style.opacity = "";
      ov.style.top = ov.style.height = hh.style.opacity = cb.style.opacity = cb.style.transform = hs.style.opacity = sg.style.opacity = "";
      for (const name of ["--cx", "--lx", "--rx", "--sx"]) ov.style.removeProperty(name);
    };
  }, [screen]);

  const { monitor: box, device: picture } = screen;

  return (
    <section className={`${styles.story} ${styles.hw}`} aria-labelledby="mechanism-title">
      <div ref={track} className={`${styles.hk} ${styles.ha}`}>
        <div ref={pin} className={styles.hp}>
          <div ref={view} className={`${styles.hv} ${styles.hvDevice}`} role="img" aria-label={screen.label}>
            <i ref={room} className={styles.bgx}>
              {/* Grows to 2.2x of the covered screen while the device comes closer. */}
              <Image src={screen.room} alt="" fill sizes="(max-width: 760px) 640vw, 260vw" />
            </i>
            <div ref={device} className={styles.dev} style={{ width: picture.width, height: picture.height }}>
              {/* The device is drawn up to about 4x (8x on phones) before the skin
                  picture takes over, so the largest file is asked for. */}
              <Image src={picture.src} alt="" width={picture.width} height={picture.height} sizes="(max-width: 760px) 840vw, 520vw" />
              <div ref={monitor} className={styles.scr} style={{ left: box.x, top: box.y, width: box.width, height: box.height }}>
                {/* Fills the screen: 1.05x the larger of its width and its height. */}
                <Image src={screen.skin} alt="" fill sizes="(max-width: 760px) 440vw, 270vw" />
              </div>
            </div>
            <div ref={overlay} className={styles.ovl}>
              <svg className={styles.bm} viewBox="0 0 840 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                  <filter id={GLOW} x="-150%" y="-150%" width="400%" height="400%"><feGaussianBlur stdDeviation="7" /></filter>
                </defs>
                <g className={styles.one}>
                  <path className={styles.cone} d="M330 38L510 38L420 454Z" />
                  <Rays from={330} to={510} step={15} x={420} y={454} />
                  <g className={styles.arc}>{ARCS.map((path, j) => <path key={path} style={{ "--j": j } as CSSProperties} d={path} />)}</g>
                  <circle className={styles.gw1} filter={`url(#${GLOW})`} cx="420" cy="454" r="34" />
                  <ellipse className={styles.co} cx="420" cy="454" rx="10" ry="13.5" />
                </g>
                <g>
                  {[...DEEP, ...SHALLOW].map((point) => (
                    <g key={`${point.x}-${point.y}`} className={styles.fo} style={{ "--d": `${point.d.toFixed(2)}s`, "--o": point.o } as CSSProperties}>
                      <Rays from={point.x - point.spread} to={point.x + point.spread} step={point.step} x={point.x} y={point.y} />
                      <circle className={styles.gw1} filter={`url(#${GLOW})`} cx={point.x} cy={point.y} r="23" />
                      <ellipse className={styles.co} cx={point.x} cy={point.y} rx="7.5" ry="10" />
                    </g>
                  ))}
                </g>
              </svg>
              {screen.layers.filter((layer) => layer.depth).map((layer) => <i key={layer.label} className={styles.ln} style={{ top: layer.top }} />)}
              {screen.layers.map((layer) => (
                <div key={layer.label} className={styles.tr} style={{ top: layer.top }}>
                  {layer.depth ? <span className={`${styles.dp} ${montserratMedium.className}`}>{layer.depth}</span> : null}
                  <span className={styles.lb}>{layer.label}</span>
                </div>
              ))}
            </div>
            <span className={styles.nt}>{screen.note}</span>
          </div>
          <div ref={wrap} className={styles.wrap}>
            <i ref={card} className={styles.cbg} />
            <div ref={heading} className={styles.hh}>
              <p className={styles.label}>HOW IT WORKS</p>
              <h2 className={styles.title} id="mechanism-title">{title}</h2>
            </div>
            <div ref={bars} className={styles.sg4} aria-hidden="true">{steps.map((step, index) => <i key={step.title} data-on={index === 0 ? "" : undefined} />)}</div>
            <ol ref={list} className={styles.hs}>
              {steps.map((step, index) => (
                <li key={step.title} data-on={index === 0 ? "" : undefined}>
                  <div className={styles.r}><span>{String(index + 1).padStart(2, "0")}</span><h3>{step.title}</h3></div>
                  <div className={styles.x}><p>{step.lines.map((line, lineIndex) => <Fragment key={line}>{lineIndex ? <br /> : null}{line}</Fragment>)}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
