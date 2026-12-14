"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { TreatmentTipStep } from "@/content/treatments/types";
import styles from "./TreatmentDetailTemplate.module.css";

export function TreatmentTipScroll({ name, tips, note }: {
  name: string;
  tips: TreatmentTipStep[];
  note?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLSpanElement>(null);
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [labelStep, setLabelStep] = useState(0);
  const [labelFading, setLabelFading] = useState(false);

  useEffect(() => {
    const scene = root.current;
    if (!scene) return;

    const steps = Array.from(scene.querySelectorAll<HTMLElement>("[data-tip-step]"));
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let currentStep: number | null = null;
    let frame = 0;
    let labelTimer = 0;
    let glowPulse: Animation | undefined;

    function update() {
      frame = 0;
      const middle = window.innerHeight / 2;
      const index = Math.max(0, steps.findLastIndex((step) => step.getBoundingClientRect().top < middle));
      if (index === currentStep) return;

      const animate = currentStep !== null && !reducedMotion.matches;
      currentStep = index;
      setActiveStep(index);
      window.clearTimeout(labelTimer);
      glowPulse?.cancel();

      if (!animate) {
        setLabelStep(index);
        setLabelFading(false);
        return;
      }

      glowPulse = glow.current?.animate(
        [{ scale: 1 }, { scale: 1.18 }, { scale: 1 }],
        { duration: 900, easing: "ease-in-out" },
      );
      setLabelFading(true);
      labelTimer = window.setTimeout(() => {
        setLabelStep(index);
        setLabelFading(false);
      }, 350);
    }

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }

    function handleMotionChange() {
      if (reducedMotion.matches) {
        window.clearTimeout(labelTimer);
        glowPulse?.cancel();
        setLabelStep(currentStep ?? 0);
        setLabelFading(false);
      }
      schedule();
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reducedMotion.addEventListener("change", handleMotionChange);
    schedule();

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reducedMotion.removeEventListener("change", handleMotionChange);
      window.cancelAnimationFrame(frame);
      window.clearTimeout(labelTimer);
      glowPulse?.cancel();
    };
  }, [tips.length]);

  const displayStep = activeStep ?? 0;
  const tip = tips[displayStep];
  if (!tip) return null;
  const label = tips[labelStep] ?? tip;

  return (
    <div ref={root} className={styles.tipScroll} data-tip-live={activeStep !== null ? "true" : undefined}>
      <div className={styles.tipStage}>
        <div className={styles.tipProgress} aria-hidden="true">
          <b>{String(displayStep + 1).padStart(2, "0")}</b>
          <span className={styles.tipProgressBar}>
            <span style={{ height: `${((displayStep + 1) / tips.length) * 100}%`, backgroundColor: tip.glow }} />
          </span>
          <span>{String(tips.length).padStart(2, "0")}</span>
        </div>
        <div className={styles.tipHandpiece}>
          <span ref={glow} className={styles.tipGlow} style={{ backgroundColor: tip.glow }} aria-hidden="true" />
          {tips.map((step, index) => (
            <Image
              key={step.handpieceImage}
              src={step.handpieceImage}
              alt={`${name} 핸드피스 — ${step.name} ${step.size}`}
              className={styles.tipHandpieceImage}
              data-tip-active={displayStep === index ? "true" : undefined}
              aria-hidden={displayStep !== index}
              fill
              sizes="(max-width: 900px) 92px, 134px"
              loading="lazy"
            />
          ))}
          <div className={styles.tipStageLabel} data-tip-fading={labelFading ? "true" : undefined} aria-hidden="true">
            <b>{label.name}</b><span>{label.size}</span>
          </div>
        </div>
      </div>
      <div className={styles.tipSteps}>
        {tips.map((step, index) => (
          <article
            className={styles.tipStep}
            key={step.handpieceImage}
            data-tip-step={index}
            data-tip-active={displayStep === index ? "true" : undefined}
            aria-current={displayStep === index ? "step" : undefined}
          >
            <div className={styles.tipStepCard}>
              <small>TIP {String(index + 1).padStart(2, "0")}</small>
              <h3>{step.name}</h3>
              <span className={styles.tipSize}>{step.size}</span>
              <p>{step.desc}</p>
              <ul className={styles.tipAreas}>{step.areas.map((area) => <li key={area}>{area}</li>)}</ul>
              {step.productImage ? (
                <div className={styles.tipProduct}>
                  <span><Image src={step.productImage} alt={`${name} ${step.name} ${step.size} 제품`} fill sizes="100px" loading="lazy" /></span>
                  정품 {step.name} {step.size}
                </div>
              ) : null}
            </div>
          </article>
        ))}
        {note}
      </div>
    </div>
  );
}
