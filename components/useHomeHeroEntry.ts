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
  const scope = scene?.closest('[data-home-intro]');
  if (!scene || !scope || matchMedia(${JSON.stringify(reducedMotion)}).matches || document.body.classList.contains('devEditActive') || /[?&](edit|content-board-preview)=1(?:&|$)/.test(location.search)) return;
  scope.setAttribute('data-home-intro-animated', '');
  const pending = ${JSON.stringify(styles.entryPending)};
  if (scrollY === 0) scene.classList.add(pending);
  const release = () => {
    if (scene.classList.contains(pending)) {
      scene.classList.remove(pending);
      scene.dataset.homeEntryExpired = '1';
    }
    window.removeEventListener('scroll', onScroll);
  };
  const onScroll = () => { if (scrollY > 0) release(); };
  window.addEventListener('scroll', onScroll, { passive: true });
  setTimeout(() => {
    release();
    if (!scope.hasAttribute('data-home-intro-ready')) {
      scope.removeAttribute('data-home-intro-animated');
      scope.setAttribute('data-home-intro-fallback', '');
    }
  }, 2500);
})();`;

export function useHomeHeroEntry(root: RefObject<HTMLDivElement | null>) {
  const speed = useRef<number | null>(null);

  useLayoutEffect(() => {
    const hero = root.current;
    if (!hero) return;
    const scene = hero;

    const reduce = window.matchMedia(reducedMotion);
    const image = scene.querySelector<HTMLImageElement>(`.${styles.openingPhoto} img`);
    let waiting = 0;
    let ending = 0;
    let finished = false;

    const entryClasses = [styles.entryPending, styles.entryPlaying, styles.entryShort];
    const motionDisabled = () => reduce.matches || isVisualEditingMode();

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

    function onScroll() {
      if (!finished && window.scrollY > 0) finishEntry();
    }

    function onMotionChange() {
      if (motionDisabled()) finishEntry();
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    reduce.addEventListener("change", onMotionChange);
    const editor = new MutationObserver(onMotionChange);
    editor.observe(document.body, { attributes: true, attributeFilter: ["class"] });

    return () => {
      finishEntry();
      editor.disconnect();
      window.removeEventListener("scroll", onScroll);
      reduce.removeEventListener("change", onMotionChange);
    };
  }, [root]);
}
