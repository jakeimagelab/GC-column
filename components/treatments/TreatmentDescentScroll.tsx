"use client";

import Image from "next/image";
import { Fragment, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { montserratMedium } from "@/app/fonts";
import type { TreatmentDescentStep, TreatmentMechanismDescent } from "@/content/treatments/types";
import styles from "./TreatmentDescent.module.css";
import story from "./TreatmentStory.module.css";

const MOBILE = "(max-width: 760px)";
// Scroll length of the pinned scene in hundredths of the screen height (its
// track is 620vh). Every range below is in these units.
const LENGTH = 520;
// The skin picture: its size, its surface (where the device stands) from the
// top, and the middle of the energy from the left.
const SKIN = { width: 3012, height: 799, top: .066, centre: .6093 };
// The device inside its picture: its size and where its wheels stand.
const DEVICE = { width: 473, height: 853, wheels: .655 };
const HAND = { width: 376, x: 188, tip: 2049 };

const clamp = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));
const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (from: number, to: number, k: number) => from + (to - from) * k;
const mark = (el: Element, name: string, on: boolean) => { if (on) el.setAttribute(name, ""); else el.removeAttribute(name); };

// The opening of the 세르프 page (docs/mockups/treatments/13-xerf-page.html,
// go() in its script): hero, AT A GLANCE and HOW IT WORKS in one pinned scene.
// The hero's device stays while the texts change, then the skin cross-section
// rises to its wheels. Wide screens: the device gets smaller and stands on the
// skin. Phones: the device fades out at its size and the handpiece fades in,
// resting on the skin. The energy then goes down in three steps and the depth
// ruler on the left fills as far as it reaches. Scrolling back reverses it.
// The picture is laid out in the height between the site's fixed header and
// bottom bar (.stage, from the small viewport, so the address bar does not
// move it); the pinned box follows the large viewport. Reduced motion: the
// same states, without the moves between them.
export function TreatmentDescentScroll({ background, hero, glance, title, steps, descent, device }: {
  background: ReactNode;
  hero: ReactNode;
  glance: ReactNode;
  title: ReactNode;
  steps: TreatmentDescentStep[];
  descent: TreatmentMechanismDescent;
  device: { src: string; alt: string; width: number; height: number };
}) {
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const skin = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLUListElement>(null);
  const texts = useRef<HTMLDivElement>(null);
  const opening = useRef<HTMLDivElement>(null);
  const lead = useRef<HTMLElement>(null);
  const machine = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const note = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const k = track.current, p = pin.current, sg = stage.current, s = skin.current, ls = ruler.current, tx = texts.current;
    const ho = opening.current, g = lead.current, d = machine.current, hm = hand.current, h = heading.current, t = panel.current;
    const br = bars.current, ol = list.current, nt = note.current;
    if (!k || !p || !sg || !s || !ls || !tx || !ho || !g || !d || !hm || !h || !t || !br || !ol || !nt) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mq = window.matchMedia(MOBILE);
    const [shallow, deeper, whole] = s.querySelectorAll<HTMLElement>("[data-energy]");
    const layers = [...ls.children] as HTMLElement[];
    let frame = 0;

    const show = (el: HTMLElement, opacity: number, y: number) => {
      el.style.opacity = String(opacity);
      el.style.visibility = opacity < .02 ? "hidden" : "";
      el.style.transform = `translateY(${y}px)`;
    };

    const go = () => {
      frame = 0;
      const q = -k.getBoundingClientRect().top / (k.offsetHeight - p.offsetHeight) * LENGTH;
      const st = (from: number, to: number) => reduced ? (q >= (from + to) / 2 ? 1 : 0) : ease(clamp(q, from, to));
      const m = mq.matches;
      const W = sg.clientWidth;
      const H = sg.clientHeight;
      const heroOn = 1 - st(10, 38);
      const glanceIn = st(42, 66), glanceOn = 1 - st(98, 114);
      const titleIn = st(114, 134), titleOn = 1 - st(166, 186);
      const arrive = st(142, 172), up = st(168, 234), stepsIn = st(218, 240);
      const deep = st(318, 384), all = st(424, 462);

      show(ho, heroOn, -36 * (1 - heroOn));
      show(g, glanceIn * glanceOn, (1 - glanceIn) * 30 - (1 - glanceOn) * 18 + (m ? 0 : 20));
      show(h, titleIn * titleOn, (1 - titleIn) * 24 - (1 - titleOn) * 24);
      show(t, stepsIn, (1 - stepsIn) * 20);

      // The height the wheels stand at (F) and the device's size: large at
      // first, then small on the risen skin (wide screens).
      const F0 = H * .94;
      const F1 = m ? H * .52 : H * .44;
      const s0 = (m ? Math.min(H * .6, W * 1.25) : H * .8) / DEVICE.height;
      const s1 = (m ? H * .235 : H * .37) / DEVICE.height;
      const size = s0 * Math.pow(s1 / s0, up);
      const x0 = W * (m ? .5 : .7);
      const x1 = W * (m ? .78 : .7);
      const x = mix(x0, x1, up);
      // Phones: the device starts below the texts, then rises to F0.
      const top = F0 - DEVICE.height * s0;
      const textEnd = tx.offsetTop + Math.max(ho.offsetTop + ho.offsetHeight, g.offsetTop + g.offsetHeight);
      const lift = m ? Math.max(0, textEnd + 14 - top) * (1 - st(108, 150)) : 0;
      const F = mix(F0, F1, up) + lift;
      if (m) {
        const out = st(158, 196);
        const on = st(202, 232);
        const hz = Math.min(W * .24, H * .17) / HAND.width;
        d.style.transform = `translate(${x0 - DEVICE.width * DEVICE.wheels * s0}px,${F - (DEVICE.height - 6) * s0}px) scale(${s0})`;
        d.style.opacity = String(1 - out);
        d.style.visibility = out > .98 ? "hidden" : "";
        hm.style.opacity = String(on);
        hm.style.transform = `translate(${W * .868}px,${F1 + 1 - (1 - on) * 14}px) scale(${hz}) translate(${-HAND.x}px,${-HAND.tip}px)`;
      } else {
        d.style.opacity = "1";
        d.style.visibility = "";
        d.style.transform = `translate(${x - DEVICE.width * DEVICE.wheels * size}px,${F - (DEVICE.height - 6) * size}px) scale(${size})`;
      }

      // The skin covers the stage from F1 down and the full width; it waits
      // below the pinned box.
      const h1 = (H - F1) / (1 - SKIN.top) * 1.02;
      const skinHeight = Math.max(h1, 0);
      const skinWidth = Math.max(h1 / SKIN.height * SKIN.width, W * (m ? 1 : 1.02), x1 / SKIN.centre, (W - x1) / (1 - SKIN.centre));
      const below = p.clientHeight - sg.offsetTop;
      const surface = mix(mix(below + skinHeight * SKIN.top + 10, F0, arrive), F1, up);
      s.style.top = "0";
      s.style.width = `${skinWidth}px`;
      s.style.height = `${skinHeight}px`;
      s.style.transform = `translate(${x1 - skinWidth * SKIN.centre}px,${surface - skinHeight * SKIN.top}px)`;
      ls.style.top = `${surface - skinHeight * SKIN.top}px`;
      ls.style.height = `${skinHeight}px`;
      ls.style.opacity = nt.style.opacity = String(stepsIn);

      // The energy, only once the device or the handpiece touches the skin.
      const first = m ? st(240, 270) : st(226, 262);
      const y = 30 + deep * 86;
      shallow.style.opacity = String(first * (1 - all));
      deeper.style.opacity = deep > 0 ? "1" : "0";
      deeper.style.maskImage = deeper.style.webkitMaskImage = `linear-gradient(#000 ${y - 16}%,transparent ${y}%)`;
      whole.style.opacity = String(all);

      const n = q < 316 ? 0 : q < 422 ? 1 : 2;
      [...ol.children].forEach((item, index) => mark(item, "data-on", index === n));
      [...br.children].forEach((item, index) => mark(item, "data-on", index === n));
      layers.forEach((layer, index) => {
        mark(layer, "data-on", stepsIn > .5 && (n === 0 ? index === 1 : n === 1 ? index === 2 || (index === 3 && deep > .74) : index > 0));
        layer.style.setProperty("--v", String(index < 2 ? first : index === 2 ? clamp(deep, .1, .74) : clamp(deep, .74, .96)));
      });
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(go); };

    // From here the device is drawn at its own size and scaled (see .xd).
    d.setAttribute("data-ready", "");
    go();
    const resize = new ResizeObserver(onScroll);
    resize.observe(sg);
    resize.observe(p);
    resize.observe(ho);
    resize.observe(g);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    mq.addEventListener("change", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      mq.removeEventListener("change", onScroll);
      d.removeAttribute("data-ready");
      // Only what this effect set; the pictures keep their own inline styles.
      for (const el of [ho, g, h, t, d, hm, s, ls, nt, shallow, deeper, whole]) {
        for (const name of ["opacity", "visibility", "transform", "top", "width", "height", "mask-image", "-webkit-mask-image"]) {
          if ((el === shallow || el === deeper || el === whole) && ["top", "width", "height"].includes(name)) continue;
          el.style.removeProperty(name);
        }
      }
    };
  }, []);

  return (
    <div className={`${story.story} ${styles.story}`}>
      <div ref={track} className={styles.track} data-switcher-hide="">
        <div ref={pin} className={styles.pin}>
          <div ref={stage} className={styles.stage}>
            <div className={styles.background} aria-hidden="true">{background}</div>
            {/* Covers the screen's width at 3.77 times its own height. */}
            <div ref={skin} className={styles.skin} role="img" aria-label={descent.label}>
              <Image src={descent.skin} alt="" fill sizes="(max-width: 760px) 200vh, max(232vh, 116vw)" />
              {descent.energy.map((src) => <Image key={src} data-energy src={src} alt="" fill sizes="(max-width: 760px) 200vh, max(232vh, 116vw)" fetchPriority="low" />)}
              <Image className={styles.under} src={descent.skin} alt="" fill sizes="(max-width: 760px) 200vh, max(232vh, 116vw)" />
            </div>
            <ul ref={ruler} className={styles.ruler} aria-hidden="true">
              {descent.layers.map((layer) => <li key={layer.label} style={{ "--a": layer.top, "--h": layer.height } as CSSProperties}>{layer.label}</li>)}
            </ul>
            <div ref={texts} className={styles.texts}>
              <div ref={opening} className={styles.hero}>{hero}</div>
              <section ref={lead} className={styles.glance} aria-labelledby="glance-title">{glance}</section>
            </div>
            <div ref={machine} className={styles.device}>
              <i />
              <Image src={device.src} alt={device.alt} width={device.width} height={device.height} sizes="(max-width: 760px) min(34vh, 71vw), 45vh" preload />
            </div>
            <div ref={hand} className={styles.hand}>
              <i />
              <Image src={descent.handpiece.src} alt={descent.handpiece.alt} width={descent.handpiece.width} height={descent.handpiece.height} sizes="(max-width: 760px) min(24vw, 17vh), 1px" />
            </div>
            <section className={styles.words} aria-labelledby="mechanism-title">
              <div ref={heading} className={styles.heading}>
                <p className={story.label}>HOW IT WORKS</p>
                <h2 className={story.title} id="mechanism-title">{title}</h2>
              </div>
              <div ref={panel} className={styles.steps}>
                <div ref={bars} className={styles.bars} aria-hidden="true">{steps.map((step, index) => <i key={step.title} data-on={index === 0 ? "" : undefined} />)}</div>
                <ol ref={list}>
                  {steps.map((step, index) => (
                    <li key={step.title} data-on={index === 0 ? "" : undefined}>
                      <span className={montserratMedium.className}>{step.tag}</span>
                      <h3>{step.title}</h3>
                      <p>{step.lines.map((line, lineIndex) => <Fragment key={line}>{lineIndex ? <br /> : null}{line}</Fragment>)}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
            <span ref={note} className={styles.note}>{descent.note}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
