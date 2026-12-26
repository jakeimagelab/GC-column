"use client";

import Image from "next/image";
import { Fragment, useCallback, useId, useRef, type CSSProperties, type ReactNode } from "react";
import type { TreatmentCardMotion, TreatmentCardsScene } from "@/content/treatments/types";
import { OligioHandpiece, OndaHandpiece, ShurinkHandpiece, TitaniumHandpiece, TreatmentHandpieceDefs } from "./TreatmentHandpieces";
import { TreatmentWaves } from "./TreatmentWaves";
import styles from "./TreatmentScenes.module.css";
import story from "./TreatmentStory.module.css";
import { useOnScreen } from "./useOnScreen";

const shared = "/uploads/treatments/shared";
const uploads = "/uploads/treatments";
const PLATE_SIZES = "(max-width: 760px) calc(100vw - 40px), (max-width: 1320px) 50vw, 610px";
// SHR: one sweep from side to side and back, as a sine in 64 straight pieces.
const SWEEP = { duration: 2 * Math.PI / 1.25 * 1000, iterations: Infinity };
const sweep = (reach: number): Keyframe[] => Array.from({ length: 65 }, (_, index) => ({ transform: `translateX(${reach * Math.sin(index / 64 * 2 * Math.PI)}%)` }));
// STACK: how deep the heat reaches after each shot, in percent of the picture.
const STACK = [44, 60, 76, 92, 108];
const SHOTS = { duration: 5400, iterations: Infinity };
const at = (seconds: number) => seconds / 5.4;
// A shot every .95s; its heat takes .55s to go down (the curve is x * x * (3 - 2 * x)).
const shots = (transform: (depth: number) => string): Keyframe[] => [
  ...[0, 1, 2, 3].flatMap((n) => [
    { offset: at(n * .95), transform: transform(STACK[n]), easing: "cubic-bezier(.33333, 0, .66667, 1)" },
    { offset: at(n * .95 + .55), transform: transform(STACK[n + 1]) },
  ]),
  { offset: 1, transform: transform(STACK[4]) },
];
const flashes: Keyframe[] = [
  ...[0, 1, 2, 3].flatMap((n) => [
    { offset: at(n * .95), opacity: 1 },
    { offset: at(n * .95 + .4), opacity: 0 },
    ...(n < 3 ? [{ offset: at((n + 1) * .95), opacity: 0 }] : []),
  ]),
  { offset: 1, opacity: 0 },
];

// The heat laid over the skin of a card.
const HEAT: Partial<Record<TreatmentCardMotion, string>> = {
  shr: `${uploads}/titanium/plate-wide.webp`,
  stack: `${uploads}/titanium/plate-stack.webp`,
  "onda-3": `${uploads}/onda/plate-on3.webp`,
  "onda-7": `${uploads}/onda/plate-on7.webp`,
  cooling: `${uploads}/oligio/plate-cool.webp`,
};

function Drawing({ motion, id }: { motion: TreatmentCardMotion; id: string }) {
  switch (motion) {
    case "shr":
    case "stack": return <TitaniumHandpiece id={id} />;
    case "onda-3":
    case "onda-7": return <OndaHandpiece id={id} type={motion} />;
    case "cooling": return <OligioHandpiece id={id} />;
    case "vibration": return <>
      <g className={styles.scShake}><OligioHandpiece id={id} /></g>
      {["M384 152q13 -22 0 -44", "M408 144q13 -30 0 -60", "M432 136q13 -38 0 -76", "M216 152q-13 -22 0 -44", "M192 144q-13 -30 0 -60", "M168 136q-13 -38 0 -76"].map((d, index) => (
        <path key={d} className={styles.scTremor} style={{ "--j": index % 3 } as CSSProperties} d={d} fill="none" stroke="#2A211C" strokeWidth="3.5" strokeLinecap="round" />
      ))}
    </>;
    case "dot": return <>
      {[186, 224, 262, 300, 338, 376, 414].map((x, index) => (
        <g key={x} className={styles.scDot} style={{ "--j": index } as CSSProperties}>
          <path d={`M${x - 9} 190 ${x} 362 ${x + 9} 190M${x - 4} 190 ${x} 362 ${x + 4} 190`} fill="none" stroke="#F2B92E" strokeWidth="1.4" opacity=".7" />
          <circle cx={x} cy="364" r="15" fill="#FFB12E" opacity=".6" filter="url(#tx-hs)" />
          <ellipse cx={x} cy="364" rx="6" ry="7.5" fill="#FFF6D2" stroke="#F0A81C" strokeWidth="2" />
        </g>
      ))}
      <ShurinkHandpiece id={id} />
    </>;
    case "line": return <>
      <g className={styles.scLine}>
        <rect x="172" y="350" width="256" height="28" rx="14" fill="#FFB12E" opacity=".62" filter="url(#tx-hs)" />
        {Array.from({ length: 20 }, (_, index) => 186 + index * 12).map((x) => (
          <Fragment key={x}>
            <path d={`M${x} 190V360`} stroke="#F2B92E" strokeWidth="1.3" opacity=".55" />
            <ellipse cx={x} cy="364" rx="5" ry="5.5" fill="#FFF6D2" stroke="#F0A81C" strokeWidth="1.6" />
          </Fragment>
        ))}
      </g>
      <ShurinkHandpiece id={id} />
    </>;
    case "clock": return <g transform="translate(300 200)" fill="none" stroke="#2A211C" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <circle r="96" stroke="#CFC4BC" />
      <path d="M0 -58V0L38 24" />
      <path d="M-96 0A96 96 0 0 1 0 -96" stroke="var(--tx-point)" strokeWidth="9" />
    </g>;
  }
}

function Plate({ motion }: { motion: TreatmentCardMotion }) {
  const plate = useRef<HTMLDivElement>(null);
  const animations = useRef<Animation[]>([]);
  const id = useId();
  const heat = HEAT[motion];
  const windowed = motion === "shr" || motion === "stack";

  // SHR goes from side to side with the heat under it; STACK stays, and its
  // heat goes deeper with every shot. The heat shows through a window (a still
  // mask) that moves over the picture while the picture inside it moves back by
  // as much, so only transform and opacity change and nothing is painted again.
  // The other motions are in the CSS.
  const onChange = useCallback((live: boolean) => {
    const el = plate.current;
    if (live && el && !animations.current.length) {
      const run = (part: string, keyframes: Keyframe[], timing: KeyframeAnimationOptions) => {
        const target = el.querySelector(`[data-part="${part}"]`);
        if (target) animations.current.push(target.animate(keyframes, timing));
      };
      if (motion === "shr") {
        run("hand", sweep(27), SWEEP);
        run("window", sweep(27), SWEEP);
        run("picture", sweep(-27), SWEEP);
      } else if (motion === "stack") {
        // The window is 1.1 pictures high; its lower edge is where the heat ends.
        run("window", shots((depth) => `translateY(${(depth - 110) / 1.1}%)`), SHOTS);
        run("picture", shots((depth) => `translateY(${110 - depth}%)`), SHOTS);
        run("window", [{ opacity: 1 }, { offset: at(4.7), opacity: 1 }, { opacity: 0 }], SHOTS);
        run("flash", flashes, SHOTS);
      }
    }
    for (const animation of animations.current) {
      if (live) {
        animation.play();
        // One clock for all of them, so that window and picture never part.
        animation.startTime = 0;
      } else animation.pause();
    }
  }, [motion]);
  useOnScreen(plate, onChange, .2);

  return (
    <div ref={plate} className={styles.scPlate} data-motion={motion}>
      {motion === "clock" ? null : <Image src={`${shared}/plate.webp`} alt="" fill sizes={PLATE_SIZES} />}
      {heat && motion !== "stack" ? <Image data-warm src={heat} alt="" fill sizes={PLATE_SIZES} /> : null}
      {heat && windowed ? <div className={styles.scWindow} data-part="window"><div data-part="picture"><Image src={heat} alt="" fill sizes={PLATE_SIZES} /></div></div> : null}
      {motion === "onda-3" || motion === "onda-7" ? <TreatmentWaves shown={motion === "onda-3" ? 0 : 1} viewBox="0 0 600 400" transform="translate(300 192) scale(.46)" /> : null}
      <svg viewBox="0 0 600 400" aria-hidden="true" data-part="hand"><Drawing motion={motion} id={id} /></svg>
      {motion === "stack" ? <svg className={styles.scFlash} viewBox="0 0 600 400" aria-hidden="true" data-part="flash"><rect x="244" y="178" width="112" height="16" rx="8" fill="#FFF2C4" filter="url(#tx-hs)" /></svg> : null}
    </div>
  );
}

// The handpieces, modes or tips of the shared treatment scenes
// (docs/mockups/treatments/14 to 18). A card shows its drawing, else its photo
// (`image`), else its text alone. Motion runs only while a card is on screen.
export function TreatmentMotionCards({ scene, title }: { scene: TreatmentCardsScene; title: ReactNode }) {
  const pictured = scene.items.some((item) => item.motion || item.image);
  return (
    <section className={`${story.story} ${styles.scCards}`} aria-labelledby="cards-title">
      {pictured ? <TreatmentHandpieceDefs /> : null}
      <div className={story.wrap}>
        <p className={story.label}>{scene.eyebrow}</p>
        <h2 className={story.title} id="cards-title">{title}</h2>
        <ul data-count={scene.items.length} style={{ "--n": scene.items.length } as CSSProperties}>
          {scene.items.map((item) => (
            <li key={item.title}>
              {item.motion ? <Plate motion={item.motion} /> : item.image ? <div className={styles.scPlate}><Image src={item.image.src} alt={item.image.alt} fill sizes={PLATE_SIZES} /></div> : null}
              <small>{item.label}</small>
              <h3>{item.title}</h3>
              <p>{item.lines.map((line, index) => <Fragment key={line}>{index ? <br /> : null}{line}</Fragment>)}</p>
            </li>
          ))}
        </ul>
        {pictured ? <p className={story.cr}>{scene.note}</p> : null}
      </div>
    </section>
  );
}
