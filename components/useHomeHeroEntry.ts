"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { isVisualEditingMode } from "@/lib/motion";
import styles from "./HomeHero.module.css";

const imageWait = 1200;
const entryDuration = 2800;
const sessionKey = "glory_intro_seen";
const reducedMotion = "(prefers-reduced-motion: reduce)";

// Run before the hero content is painted on a server-rendered page. If hydration
// never takes over, release the pending state so the content remains readable.
export const homeHeroEntryBootstrap = `(() => {
  const scene = document.currentScript?.parentElement;
  if (!scene || matchMedia(${JSON.stringify(reducedMotion)}).matches || scrollY > 0 || document.body.classList.contains('devEditActive') || /[?&](edit|content-board-preview)=1(?:&|$)/.test(location.search)) return;
  const pending = ${JSON.stringify(styles.entryPending)};
  scene.classList.add(pending);
  const release = () => {
    if (scene.classList.contains(pending)) {
      scene.classList.remove(pending);
      scene.dataset.homeEntryExpired = '1';
    }
    window.removeEventListener('scroll', onScroll);
  };
  const onScroll = () => { if (scrollY > 0) release(); };
  window.addEventListener('scroll', onScroll, { passive: true });
  setTimeout(release, 2500);
})();`;

export function useHomeHeroEntry(root: RefObject<HTMLDivElement | null>, scrollDistance: number) {
  const speed = useRef<number | null>(null);

  useLayoutEffect(() => {
    const hero = root.current;
    if (!hero) return;
    const scene = hero;

    const reduce = window.matchMedia(reducedMotion);
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const image = scene.querySelector<HTMLImageElement>(`.${styles.heroMedia} img`);
    let waiting = 0;
    let ending = 0;
    let finished = false;
    let frame = 0;
    let x = 0;
    let y = 0;
    let targetX = 0;
    let targetY = 0;

    const entryClasses = [styles.entryPending, styles.entryPlaying, styles.entryShort];
    const parallaxProperties = ["--home-entry-image-x", "--home-entry-image-y", "--home-entry-copy-x", "--home-entry-copy-y", "--home-entry-image-scale"];
    const motionDisabled = () => reduce.matches || isVisualEditingMode();
    const parallaxAllowed = () => finePointer.matches && !motionDisabled() && window.scrollY / scrollDistance <= .05;

    function stopWaiting() {
      window.clearTimeout(waiting);
      image?.removeEventListener("load", startEntry);
      image?.removeEventListener("error", startEntry);
    }

    function finishEntry() {
      finished = true;
      stopWaiting();
      window.clearTimeout(ending);
      scene.classList.remove(...entryClasses);
    }

    function startEntry() {
      if (finished) return;
      if (motionDisabled() || window.scrollY > 0 || !scene.classList.contains(styles.entryPending)) {
        finishEntry();
        return;
      }
      stopWaiting();
      scene.classList.replace(styles.entryPending, styles.entryPlaying);
      ending = window.setTimeout(finishEntry, entryDuration * (speed.current ?? 1) + 60);
    }

    if (motionDisabled() || window.scrollY > 0 || scene.dataset.homeEntryExpired) {
      finishEntry();
    } else {
      if (speed.current === null) {
        speed.current = 1;
        try {
          const seen = sessionStorage.getItem(sessionKey) === "1";
          sessionStorage.setItem(sessionKey, "1");
          if (seen) speed.current = .33;
        } catch {
          // Storage may be unavailable in private browsing or embedded pages.
        }
      }
      scene.classList.add(styles.entryPending);
      scene.classList.toggle(styles.entryShort, speed.current === .33);

      if (!image || image.complete) startEntry();
      else {
        image.addEventListener("load", startEntry);
        image.addEventListener("error", startEntry);
        waiting = window.setTimeout(startEntry, imageWait);
      }
    }

    function updateParallax() {
      frame = 0;
      if (!parallaxAllowed()) {
        targetX = 0;
        targetY = 0;
      }
      x += (targetX - x) * .08;
      y += (targetY - y) * .08;
      const settled = Math.abs(x - targetX) < .05 && Math.abs(y - targetY) < .05;
      if (settled) {
        x = targetX;
        y = targetY;
      }
      scene.style.setProperty("--home-entry-image-x", `${x.toFixed(3)}px`);
      scene.style.setProperty("--home-entry-image-y", `${y.toFixed(3)}px`);
      scene.style.setProperty("--home-entry-copy-x", `${(-x / 2).toFixed(3)}px`);
      scene.style.setProperty("--home-entry-copy-y", `${(-y / 2).toFixed(3)}px`);

      // Cover the viewport even when a fast scroll shrinks the existing image
      // scale before the remaining parallax offset has returned to zero.
      const progress = Math.max(0, Math.min(1, window.scrollY / scrollDistance));
      const scrollScale = 1.06 - .06 * progress;
      const coverScale = 1 + 2 * Math.max(Math.abs(x) / window.innerWidth, Math.abs(y) / window.innerHeight);
      scene.style.setProperty("--home-entry-image-scale", String(Math.max(1, coverScale / scrollScale)));
      if (!settled) scheduleParallax();
    }

    function scheduleParallax() {
      if (!frame) frame = window.requestAnimationFrame(updateParallax);
    }

    function resetParallax(immediate = false) {
      targetX = 0;
      targetY = 0;
      if (immediate) {
        window.cancelAnimationFrame(frame);
        frame = 0;
        x = 0;
        y = 0;
        parallaxProperties.forEach((property) => scene.style.removeProperty(property));
      } else if (x || y) scheduleParallax();
    }

    function onPointerMove(event: PointerEvent) {
      if (!parallaxAllowed() || event.pointerType !== "mouse") return;
      const normalize = (position: number, size: number) => Math.max(-1, Math.min(1, position / size * 2 - 1));
      targetX = normalize(event.clientX, window.innerWidth) * Math.min(12, scene.clientWidth * .025);
      targetY = normalize(event.clientY, window.innerHeight) * Math.min(12, scene.clientHeight * .025);
      scheduleParallax();
    }

    function onPointerOut(event: PointerEvent) {
      if (!event.relatedTarget) resetParallax();
    }

    function onBlur() {
      resetParallax();
    }

    function onScroll() {
      if (!finished && window.scrollY > 0) finishEntry();
      if (!parallaxAllowed()) resetParallax();
    }

    function onMotionChange() {
      if (motionDisabled()) finishEntry();
      if (!parallaxAllowed()) resetParallax(true);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerout", onPointerOut, { passive: true });
    window.addEventListener("blur", onBlur);
    reduce.addEventListener("change", onMotionChange);
    finePointer.addEventListener("change", onMotionChange);
    const editor = new MutationObserver(onMotionChange);
    editor.observe(document.body, { attributes: true, attributeFilter: ["class"] });

    return () => {
      finishEntry();
      resetParallax(true);
      editor.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("blur", onBlur);
      reduce.removeEventListener("change", onMotionChange);
      finePointer.removeEventListener("change", onMotionChange);
    };
  }, [root, scrollDistance]);
}
