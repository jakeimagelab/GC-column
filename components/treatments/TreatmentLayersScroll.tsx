"use client";

import Image from "next/image";
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { montserratMedium } from "@/app/fonts";
import type { TreatmentLayersScene } from "@/content/treatments/types";
import { TreatmentWaveDefs } from "./TreatmentHandpieces";
import { TreatmentWaves } from "./TreatmentWaves";
import styles from "./TreatmentScenes.module.css";
import story from "./TreatmentStory.module.css";
import { useOnScreen } from "./useOnScreen";

const SKIN = "/uploads/treatments/shared/skin.webp";
// Where the layers of that picture lie.
const LAYERS = [
  { label: "표피", top: "6.5%", height: "8%" },
  { label: "진피층", top: "15.2%", height: "38%" },
  { label: "피하지방층", top: "54%", height: "24.6%" },
  { label: "근막층", top: "79.4%", height: "5.8%" },
];

// HOW IT WORKS of the shared treatment scenes (docs/mockups/treatments/14 to
// 18): the skin stays, and each step changes the heat laid over it, the marked
// layers and the text. Scrolling back reverses it. Reduced motion: the same
// steps, without the fades.
export function TreatmentLayersScroll({ scene, title }: { scene: TreatmentLayersScene; title: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const count = scene.steps.length;
  useOnScreen(view);

  useEffect(() => {
    const b = track.current, p = pin.current;
    if (!b || !p) return;
    let frame = 0;
    const go = () => {
      frame = 0;
      const progress = -b.getBoundingClientRect().top / (b.offsetHeight - p.offsetHeight || 1);
      setStep(Math.max(0, Math.min(count - 1, Math.floor((progress + .06) / (1.02 / count)))));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(go); };
    go();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [count]);

  const on = (value: boolean) => value ? "" : undefined;

  return (
    <section className={`${story.story} ${styles.scLayers}`} aria-labelledby="mechanism-title">
      <div ref={track} className={`${story.hk} ${story.tgt} ${styles.scLayersTrack}`} style={{ "--steps": count } as CSSProperties}>
        <div ref={pin} className={story.hp}>
          <div className={story.wrap}>
            <div className={story.hh}>
              <p className={story.label}>HOW IT WORKS</p>
              <h2 className={story.title} id="mechanism-title">{title}</h2>
            </div>
            <div ref={view} className={`${story.hv} ${styles.scSkin}`} role="img" aria-label={scene.label} data-deep={on(scene.steps.some((item) => item.layers.includes(3)))}>
              <div className={styles.scArt}>
                <Image src={SKIN} alt="" fill sizes="(max-width: 760px) 100vw, 840px" />
                {scene.steps.map((item, index) => <Image key={item.image} data-on={on(index === step)} data-heat src={item.image} alt="" fill sizes="(max-width: 760px) 100vw, 840px" />)}
                {scene.waves ? <><TreatmentWaveDefs /><TreatmentWaves shown={step} viewBox="0 0 1412 1008" transform="translate(706 104) scale(1.62)" /></> : null}
              </div>
              <ul className={styles.scRuler} aria-hidden="true">
                {LAYERS.map((layer, index) => <li key={layer.label} data-on={on(scene.steps[step].layers.includes(index))} style={{ "--a": layer.top, "--h": layer.height } as CSSProperties}>{layer.label}</li>)}
              </ul>
            </div>
            <div className={story.sg4} aria-hidden="true">{scene.steps.map((item, index) => <i key={item.title} data-on={on(index === step)} />)}</div>
            <ol className={story.hs}>
              {scene.steps.map((item, index) => (
                <li key={item.title} data-on={on(index === step)}>
                  <div className={story.r}><h3>{item.figure ? <span className={`${montserratMedium.className} ${styles.scStepFigure}`}>{item.title}</span> : item.title}</h3></div>
                  <div className={story.x}><p>{item.lines.map((line, lineIndex) => <Fragment key={line}>{lineIndex ? <br /> : null}{line}</Fragment>)}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
