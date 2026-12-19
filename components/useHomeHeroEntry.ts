"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { isVisualEditingMode } from "@/lib/motion";
import styles from "./HomeHero.module.css";

const decodeWait = 1200;
const fallbackWait = 5000;
const sessionKey = "glory_intro_seen";
const reducedMotion = "(prefers-reduced-motion: reduce)";

// The server renders the pending class before the image can paint. If hydration
// never takes over, the CSS fallback still plays the full dissolve.
export const homeHeroEntryBootstrap = `(() => {
  const scene = document.currentScript?.parentElement;
  const scope = scene?.closest('[data-home-intro]');
  if (!scene || !scope) return;
  const pending = ${JSON.stringify(styles.entryPending)};
  if (matchMedia(${JSON.stringify(reducedMotion)}).matches || document.body.classList.contains('devEditActive') || /[?&](edit|content-board-preview)=1(?:&|$)/.test(location.search)) {
    scene.classList.remove(pending);
    return;
  }
  scope.setAttribute('data-home-intro-animated', '');
  if (scrollY > 0) {
    scene.classList.remove(pending);
    scene.dataset.homeEntryExpired = '1';
  }
  const fallback = () => {
    scene.dataset.homeEntryExpired = '1';
    scope.removeAttribute('data-home-intro-animated');
    scope.setAttribute('data-home-intro-fallback', '');
  };
  const onScroll = () => {
    if (scrollY <= 0) return;
    if (!scope.hasAttribute('data-home-intro-ready')) {
      scene.classList.remove(pending);
      fallback();
    }
    window.removeEventListener('scroll', onScroll);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  setTimeout(() => {
    if (!scope.hasAttribute('data-home-intro-ready')) {
      fallback();
    }
    window.removeEventListener('scroll', onScroll);
  }, ${fallbackWait});
})();`;

export const homeHeroNoScriptStyles = `
  .${styles.entryPending} .${styles.mediaLayer},
  .${styles.entryPending} .${styles.openingTitle} { animation: none !important; opacity: 1 !important; }
  .${styles.entryPending} .${styles.mediaMotion} { animation: none !important; filter: none !important; }
`;

export function useHomeHeroEntry(root: RefObject<HTMLDivElement | null>) {
  const seen = useRef<boolean | null>(null);

  useLayoutEffect(() => {
    const hero = root.current;
    if (!hero) return;
    const scene = hero;

    const reduce = window.matchMedia(reducedMotion);
    const image = scene.querySelector<HTMLImageElement>(`.${styles.openingPhoto} img`);
    const cueLine = scene.querySelector<HTMLElement>(`.${styles.cueLineEntry}`);
    let decodeTimeout = 0;
    let frame = 0;
    let queued = false;
    let finished = false;

    const entryClasses = [styles.entryPending, styles.entryPlaying, styles.entryShort];
    const motionDisabled = () => reduce.matches || isVisualEditingMode();

    function stopWaiting() {
      window.clearTimeout(decodeTimeout);
      image?.removeEventListener("load", imageReady);
      image?.removeEventListener("error", imageReady);
      window.cancelAnimationFrame(frame);
    }

    function finishEntry() {
      finished = true;
      stopWaiting();
      scene.classList.remove(...entryClasses);
      scene.removeAttribute("data-home-entry-managed");
    }

    function startEntry() {
      if (finished) return;
      if (motionDisabled() || window.scrollY > 0 || !scene.classList.contains(styles.entryPending)) {
        finishEntry();
        return;
      }
      stopWaiting();
      scene.classList.replace(styles.entryPending, styles.entryPlaying);
    }

    function queueEntry() {
      if (finished || queued) return;
      queued = true;
      window.clearTimeout(decodeTimeout);
      // Let the dark initial frame paint even when the image is cached.
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(startEntry);
      });
    }

    function imageReady() {
      if (finished) return;
      image?.removeEventListener("load", imageReady);
      image?.removeEventListener("error", imageReady);
      if (image?.naturalWidth && typeof image.decode === "function") {
        decodeTimeout = window.setTimeout(queueEntry, decodeWait);
        void image.decode().then(queueEntry, queueEntry);
      } else {
        queueEntry();
      }
    }

    if (motionDisabled() || window.scrollY > 0) {
      finishEntry();
    } else if (!scene.dataset.homeEntryExpired) {
      if (seen.current === null) {
        seen.current = false;
        try {
          seen.current = sessionStorage.getItem(sessionKey) === "1";
          sessionStorage.setItem(sessionKey, "1");
        } catch {
          // Storage may be unavailable in private browsing or embedded pages.
        }
      }
      scene.setAttribute("data-home-entry-managed", "");
      scene.classList.add(styles.entryPending);
      scene.classList.toggle(styles.entryShort, seen.current);

      if (!image || image.complete) imageReady();
      else {
        image.addEventListener("load", imageReady);
        image.addEventListener("error", imageReady);
      }
    }

    function onEntryEnd(event: AnimationEvent) {
      if (event.target === cueLine) finishEntry();
    }

    function onScroll() {
      if (!finished && window.scrollY > 0) finishEntry();
    }

    function onMotionChange() {
      if (motionDisabled()) finishEntry();
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    cueLine?.addEventListener("animationend", onEntryEnd);
    reduce.addEventListener("change", onMotionChange);
    const editor = new MutationObserver(onMotionChange);
    editor.observe(document.body, { attributes: true, attributeFilter: ["class"] });

    return () => {
      finishEntry();
      editor.disconnect();
      window.removeEventListener("scroll", onScroll);
      cueLine?.removeEventListener("animationend", onEntryEnd);
      reduce.removeEventListener("change", onMotionChange);
    };
  }, [root]);
}
