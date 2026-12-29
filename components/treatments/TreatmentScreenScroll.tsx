"use client";

import Image from "next/image";
import { Fragment, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { montserratMedium } from "@/app/fonts";
import type { TreatmentMechanismScreen, TreatmentScreenStep } from "@/content/treatments/types";
import styles from "./TreatmentStory.module.css";

const MOBILE = "(max-width: 760px)";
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

type Intro = { background: ReactNode; hero: ReactNode; glance: ReactNode };

// HOW IT WORKS (docs/mockups/treatments/12-ulthera-page.html, "앞부분" script).
// With `intro` (710vh): the hero on its dark background, then AT A GLANCE in
// the same place, then the background clears to the bright room and the title
// of this section comes in (the first 150vh); the device stays the same
// picture throughout. After that, as without `intro` (560vh): into the
// device's monitor until the skin picture fills the screen; the card with the
// four steps comes in (left on wide screens, from below on phones) and the
// steps follow the scroll. Scrolling back reverses everything.
// CSS places the device where the scene opens (.slot), so the first screen is
// right before this script runs; the script measures that place and moves on
// from it, in requestAnimationFrame, not in React state. Reduced motion: no
// pinning or zoom; hero, AT A GLANCE, then the skin picture with every label
// and all steps, one after another.
export function TreatmentScreenScroll({ title, steps, screen, intro }: {
  title: ReactNode;
  steps: TreatmentScreenStep[];
  screen: TreatmentMechanismScreen;
  intro?: Intro;
}) {
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLElement>(null);
  const dark = useRef<HTMLDivElement>(null);
  const texts = useRef<HTMLDivElement>(null);
  const opening = useRef<HTMLDivElement>(null);
  const glance = useRef<HTMLElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const device = useRef<HTMLDivElement>(null);
  const monitor = useRef<HTMLDivElement>(null);
  const skin = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLElement>(null);
  const card = useRef<HTMLElement>(null);
  const heading = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const withIntro = Boolean(intro);

  useLayoutEffect(() => {
    const a = track.current, hp = pin.current, v = view.current, bx = room.current, d = device.current, sc = monitor.current, sl = slot.current;
    const sv = skin.current, ov = overlay.current, w = wrap.current, cb = card.current, hh = heading.current, sg = bars.current, hs = list.current;
    if (!a || !hp || !v || !bx || !d || !sc || !sl || !sv || !ov || !w || !cb || !hh || !sg || !hs) return;
    const hb = dark.current, tx = texts.current, ho = opening.current, gh = glance.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mq = window.matchMedia(MOBILE);
    const items = [...hs.children] as HTMLElement[];
    const marks = [...sg.children] as HTMLElement[];
    const { monitor: box, device: picture } = screen;
    const MX = box.x + box.width / 2;
    const MY = box.y + box.height / 2;
    // Scroll lengths in hundredths of the screen height.
    const before = withIntro ? 150 : 0;
    let frameId = 0;
    let shown = -1;

    const mark = (el: Element, name: string, on: boolean) => { if (on) el.setAttribute(name, ""); else el.removeAttribute(name); };
    const act = (n: number) => {
      if (n === shown) return;
      shown = n;
      items.forEach((item, index) => mark(item, "data-on", reduced || index === n));
      marks.forEach((item, index) => mark(item, "data-on", index === n));
    };

    // The skin's drawing and labels, over the skin at its final size s1.
    const placeOverlay = (W: number, H: number, T: number, s1: number, m: boolean) => {
      ov.style.top = `${(H + T) / 2 - box.height / 2 * s1}px`;
      ov.style.height = `${box.height * s1}px`;
      const wl = w.offsetLeft;
      const cr = wl + 400;
      const wr = Math.min(wl + w.offsetWidth, innerWidth > 1024 ? W - RAIL : W);
      ov.style.setProperty("--cx", `${m ? W / 2 : (cr + wr) / 2}px`);
      ov.style.setProperty("--lx", `${m ? 0 : cr}px`);
      ov.style.setProperty("--rx", `${m ? 0 : W - wr}px`);
      const R = m ? W : wr - cr;
      const u = box.height * s1 / 600;
      ov.style.setProperty("--sx", String(Math.min(0, (R - (m ? 56 : 130)) / (6 * u) - 68)));
    };

    const still = () => {
      const W = sv.clientWidth;
      const H = sv.clientHeight;
      placeOverlay(W, H, 0, Math.max(H / box.height, W / box.width) * 1.05, mq.matches);
      act(3);
      for (const name of ["data-see", "data-s2", "data-s3", "data-s4"]) mark(v, name, true);
    };

    const go = () => {
      frameId = 0;
      if (reduced) { still(); return; }
      const rect = a.getBoundingClientRect();
      const at = -rect.top / (rect.height - innerHeight) * (before + 460);
      const q = (at - before) / 460;
      const m = mq.matches;
      const W = hp.clientWidth;
      const VH = hp.clientHeight;
      // On phones the skin fills the part below the site's fixed header.
      const T = parseFloat(getComputedStyle(hp).getPropertyValue("--tx-head")) || 0;
      const z = ease(clamp(q, .04, .38));
      const e = ease(clamp(q, .41, .49));
      const H = VH - (m ? cb.offsetHeight * e : 0);

      // The opening: hero out, AT A GLANCE in and out, dark background out,
      // this section's title in.
      const heroOut = withIntro ? ease(clamp(at, 10, 38)) : 1;
      const glanceIn = withIntro ? ease(clamp(at, 42, 66)) : 1;
      const glanceOut = withIntro ? ease(clamp(at, 98, 114)) : 1;
      const clear = withIntro ? ease(clamp(at, 108, 152)) : 1;
      const titleIn = withIntro ? ease(clamp(at, 134, 156)) : 1;
      if (ho) {
        ho.style.opacity = String(1 - heroOut);
        ho.style.transform = `translateY(${-36 * heroOut}px)`;
        // Hidden, so its links take neither clicks nor the keyboard.
        ho.style.visibility = heroOut > .98 ? "hidden" : "";
      }
      if (gh) {
        gh.style.opacity = String(glanceIn * (1 - glanceOut));
        gh.style.transform = `translateY(${(1 - glanceIn) * 30 - glanceOut * 18}px)`;
      }
      if (hb) hb.style.opacity = String(1 - clear);
      mark(v, "data-dark", withIntro && clear < .4);

      // Where CSS put the device (s0, left, top), and where it stands once the
      // text above it is gone: on phones it starts lower, below the text.
      const frame = v.getBoundingClientRect();
      const start = sl.getBoundingClientRect();
      const s0 = start.width / picture.width;
      const left = start.left - frame.left;
      const top = start.top - frame.top;
      const rest = m ? VH - (parseFloat(getComputedStyle(sl).marginBottom) || 0) - start.height : top;
      const lift = Math.max(0, top - rest) * (1 - clear);

      const s1 = Math.max((H - T) / box.height, W / box.width) * 1.05;
      const s = s0 * Math.pow(s1 / s0, z);
      const k = (s - s0) / (s1 - s0);
      const x0 = left + MX * s0;
      const y0 = rest + MY * s0;
      const px = x0 + (W / 2 - x0) * k;
      const py = y0 + ((H + T) / 2 - y0) * k + lift;
      v.style.height = `${H}px`;
      d.style.transform = `translate(${px - MX * s - left}px,${py - MY * s - top}px) scale(${s})`;
      bx.style.transformOrigin = `${x0 / W * 100}% ${y0 / VH * 100}%`;
      bx.style.transform = `scale(${1 + k * 1.2})`;
      sc.style.opacity = String(clamp(z, .55, .86));
      placeOverlay(W, H, T, s1, m);
      hh.style.opacity = String(Math.max(1 - clamp(z, .22, .42), m ? 0 : e) * titleIn);
      cb.style.opacity = String(m ? 1 : e);
      cb.style.transform = m ? `translateY(${(1 - e) * 100}%)` : `translateX(${(e - 1) * 46}px)`;
      hs.style.opacity = sg.style.opacity = String(clamp(e, .5, 1));
      const n = q < .58 ? 0 : q < .71 ? 1 : q < .84 ? 2 : 3;
      act(n);
      mark(v, "data-see", e > .98);
      mark(v, "data-s2", n > 0);
      mark(v, "data-s3", n > 1);
      mark(v, "data-s4", n > 2);
    };
    const onScroll = () => { if (!frameId) frameId = requestAnimationFrame(go); };
    const onResize = () => { shown = -1; onScroll(); };

    // From here the device is drawn at its own size and scaled (see .dev).
    if (!reduced) d.setAttribute("data-ready", "");
    go();
    const resize = new ResizeObserver(onResize);
    resize.observe(hp);
    if (tx) resize.observe(tx);
    if (!reduced) window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    mq.addEventListener("change", onResize);
    return () => {
      cancelAnimationFrame(frameId);
      resize.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      mq.removeEventListener("change", onResize);
      d.removeAttribute("data-ready");
      // Only what this effect set; React keeps its own inline styles.
      v.style.height = d.style.transform = bx.style.transform = bx.style.transformOrigin = sc.style.opacity = "";
      ov.style.top = ov.style.height = hh.style.opacity = cb.style.opacity = cb.style.transform = hs.style.opacity = sg.style.opacity = "";
      for (const el of [ho, gh, hb]) if (el) el.style.opacity = el.style.transform = el.style.visibility = "";
      for (const name of ["--cx", "--lx", "--rx", "--sx"]) ov.style.removeProperty(name);
    };
  }, [screen, withIntro]);

  const { monitor: box, device: picture } = screen;

  // Lengths inside the device picture, in its own pixels (see .dev).
  const px = (value: number) => `calc(${value} * var(--k))`;

  return (
    <div className={`${styles.story} ${intro ? styles.lead : ""}`}>
      <div ref={track} className={`${styles.hk} ${styles.ha}`} data-switcher-hide="">
        <div ref={pin} className={styles.hp}>
          <div ref={view} className={`${styles.hv} ${styles.hvDevice}`} data-dark={intro ? "" : undefined}>
            <i ref={room} className={styles.bgx}>
              {/* Grows to 2.2x of the covered screen while the device comes closer. */}
              <Image src={screen.room} alt="" fill sizes="(max-width: 760px) 640vw, 260vw" />
            </i>
            <div className={styles.stage} style={{ "--pw": picture.width, "--ph": picture.height, "--mx": box.x + box.width / 2 } as CSSProperties}>
              {intro ? <div ref={dark} className={styles.hbg} aria-hidden="true">{intro.background}</div> : null}
              {intro ? <div ref={texts} className={styles.texts}>
                <div ref={opening} className={styles.hro}>{intro.hero}</div>
                <section ref={glance} className={styles.ghh} aria-labelledby="glance-title">{intro.glance}</section>
              </div> : null}
              <div ref={slot} className={styles.slot}>
                <div ref={device} className={styles.dev}>
                  {/* The device is drawn up to about 4x (8x on phones) before the skin
                      picture takes over, so the largest file is asked for. */}
                  <Image src={picture.src} alt="" width={picture.width} height={picture.height} sizes="(max-width: 760px) 840vw, 520vw" preload={Boolean(intro)} />
                  <div ref={monitor} className={styles.scr} style={{ left: px(box.x), top: px(box.y), width: px(box.width), height: px(box.height) }}>
                    {/* Fills the screen: 1.05x the larger of its width and its height. */}
                    <Image src={screen.skin} alt="" fill sizes="(max-width: 760px) 440vw, 270vw" fetchPriority="low" />
                  </div>
                </div>
              </div>
            </div>
            <div ref={skin} className={styles.skin}>
              {/* Reduced motion only (not displayed, so not loaded, otherwise). */}
              <Image className={styles.still} src={screen.skin} alt="" fill sizes="(max-width: 760px) 200vw, 110vw" />
              <div ref={overlay} className={styles.ovl} role="img" aria-label={screen.label}>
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
          </div>
          <section ref={wrap} className={styles.wrap} aria-labelledby="mechanism-title">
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
          </section>
        </div>
      </div>
    </div>
  );
}
