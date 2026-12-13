"use client";

import { useEffect } from "react";
import { useDesktopMotion } from "./useDesktopMotion";
import { isVisualEditingMode } from "@/lib/motion";

const clamp = (value:number) => Math.min(1,Math.max(0,value));
const SEARCH_DOCK_DISTANCE = 120;

export function ColumnMainMotion() {
  const desktop = useDesktopMotion();
  useEffect(() => {
    const anchor = document.querySelector<HTMLElement>("[data-column-search-anchor]");
    const dock = document.querySelector<HTMLElement>("[data-column-search-dock]");
    if (!anchor || !dock) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let lastProgress = "";
    let wasDocked = false;

    const updateDock = () => {
      frame = 0;
      const distance = anchor.getBoundingClientRect().bottom;
      const docked = distance <= 0;
      const progress = reducedMotion.matches ? Number(docked) : clamp(1 - distance / SEARCH_DOCK_DISTANCE);
      const eased = (progress * progress * (3 - 2 * progress)).toFixed(4);

      if (eased !== lastProgress) {
        dock.style.setProperty("--column-dock-progress", eased);
        lastProgress = eased;
      }
      if (docked !== wasDocked) {
        dock.toggleAttribute("data-column-search-docked", docked);
        wasDocked = docked;
      }
    };
    const scheduleDock = () => {
      if (!frame) frame = window.requestAnimationFrame(updateDock);
    };

    updateDock();
    window.addEventListener("scroll", scheduleDock, { passive: true });
    window.addEventListener("resize", scheduleDock);
    reducedMotion.addEventListener("change", scheduleDock);
    return () => {
      window.removeEventListener("scroll", scheduleDock);
      window.removeEventListener("resize", scheduleDock);
      reducedMotion.removeEventListener("change", scheduleDock);
      if (frame) window.cancelAnimationFrame(frame);
      dock.style.removeProperty("--column-dock-progress");
      dock.removeAttribute("data-column-search-docked");
    };
  }, []);

  useEffect(() => {
    if (!desktop) return;
    const page = document.querySelector<HTMLElement>("[data-column-page]");
    const hero = document.querySelector<HTMLElement>("[data-column-hero]");
    if (!page || !hero) return;

    const disabled = isVisualEditingMode() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-column-section-motion]"));
    const parallaxNodes = Array.from(document.querySelectorAll<HTMLElement>("[data-column-parallax]"));
    const activeParallax = new Set<HTMLElement>();
    const lastParallax = new WeakMap<HTMLElement,string>();
    const parallaxRevealListeners = new Map<HTMLElement,(event:AnimationEvent) => void>();
    const parallaxSettleTimers = new Map<HTMLElement,number>();
    let frame = 0;
    let targetY = window.scrollY;
    let smoothY = window.scrollY;
    let needsMeasure = true;
    let heroTop = 0;
    let heroTravel = 1;
    let viewportHeight = window.innerHeight;
    let distanceScale = window.innerWidth <= 640 ? .5 : 1;
    let lastHeroProgress = "";
    let lastHeroEased = "";
    let entryStarted = false;
    let transitionObserver:MutationObserver | null = null;

    const startEntry = () => {
      if (entryStarted) return;
      entryStarted = true;
      hero.setAttribute("data-column-entry-armed","");
      requestAnimationFrame(() => requestAnimationFrame(() => hero.setAttribute("data-column-entry-ready","")));
    };

    if (disabled) {
      page.setAttribute("data-motion-disabled","");
      hero.setAttribute("data-column-entry-ready","");
      sections.forEach((section) => section.setAttribute("data-column-motion-active",""));
      return () => {
        page.removeAttribute("data-motion-disabled");
        hero.removeAttribute("data-column-entry-ready");
      };
    }

    const root = document.documentElement;
    const transitionActive = root.dataset.columnTransition === "active" && root.dataset.columnTransitionDirection === "to-column";
    if (transitionActive) {
      transitionObserver = new MutationObserver(() => {
        if (root.dataset.columnTransition !== "arrived") return;
        startEntry();
        transitionObserver?.disconnect();
      });
      transitionObserver.observe(root,{ attributes:true, attributeFilter:["data-column-transition"] });
    } else startEntry();

    const measure = () => {
      viewportHeight = window.innerHeight;
      distanceScale = window.innerWidth <= 640 ? .5 : 1;
      heroTop = hero.getBoundingClientRect().top+window.scrollY;
      heroTravel = Math.max(hero.offsetHeight-viewportHeight,1);
      needsMeasure = false;
    };

    const update = (scrollY: number) => {
      if (needsMeasure) measure();
      const desktop = window.innerWidth >= 1024;
      const rawProgress = desktop ? clamp((scrollY-heroTop)/heroTravel) : 0;
      const exit = desktop ? clamp((rawProgress-.12)/.88) : 0;
      const eased = exit*exit*(3-2*exit);
      const progressValue = rawProgress.toFixed(4);
      const easedValue = eased.toFixed(4);

      if (progressValue !== lastHeroProgress) {
        hero.style.setProperty("--column-hero-progress",progressValue);
        lastHeroProgress = progressValue;
      }
      if (easedValue !== lastHeroEased) {
        page.style.setProperty("--column-hero-eased",easedValue);
        lastHeroEased = easedValue;
      }
      if (!hero.hasAttribute("data-column-hero-ready")) hero.setAttribute("data-column-hero-ready","");

      activeParallax.forEach((node) => {
        if (node.hasAttribute("data-column-parallax-after-reveal") && !node.hasAttribute("data-column-parallax-ready")) return;
        const progressScope = node.closest<HTMLElement>("[data-column-section-motion]") ?? node;
        const progressRect = progressScope.getBoundingClientRect();
        const progressTop = progressRect.top + window.scrollY - scrollY;
        const mobileRange = window.innerWidth < 768 ? node.dataset.columnParallaxMobile : undefined;
        const range = mobileRange !== undefined
          ? Number(mobileRange)
          : Number(node.dataset.columnParallax || 60)*distanceScale;
        const progress = clamp((viewportHeight-progressTop)/(viewportHeight+progressRect.height));
        const value = `${((progress-.5)*range).toFixed(2)}px`;
        if (lastParallax.get(node) === value) return;
        node.style.setProperty("--column-parallax-y",value);
        lastParallax.set(node,value);
      });
    };

    const tick = () => {
      const difference = targetY-smoothY;
      if (Math.abs(difference)<.5) smoothY = targetY;
      else smoothY += difference*.14;
      update(smoothY);
      if (Math.abs(targetY-smoothY)>=.5) frame = window.requestAnimationFrame(tick);
      else frame = 0;
    };
    const schedule = () => {
      targetY = window.scrollY;
      if (frame) return;
      frame = window.requestAnimationFrame(tick);
    };
    const scheduleMeasure = () => {
      needsMeasure = true;
      schedule();
    };

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const section = entry.target as HTMLElement;
        requestAnimationFrame(() => section.setAttribute("data-column-motion-active",""));
        observer.unobserve(section);
      });
    },{ threshold:.06, rootMargin:"0px 0px -6% 0px" });
    sections.forEach((section) => {
      section.setAttribute("data-column-motion-ready","");
      observer.observe(section);
    });

    const parallaxObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const node = entry.target as HTMLElement;
        if (entry.isIntersecting) activeParallax.add(node);
        else activeParallax.delete(node);
      });
      schedule();
    },{ rootMargin:"25% 0px 25% 0px" });
    parallaxNodes.forEach((node) => parallaxObserver.observe(node));
    parallaxNodes.forEach((node) => {
      if (!node.hasAttribute("data-column-parallax-after-reveal")) return;
      const onRevealEnd = (event:AnimationEvent) => {
        if (!(event.target instanceof HTMLElement) || !event.target.hasAttribute("data-motion-item")) return;
        node.setAttribute("data-column-parallax-ready","");
        node.setAttribute("data-column-parallax-settling","");
        const timer = window.setTimeout(() => {
          node.removeAttribute("data-column-parallax-settling");
          parallaxSettleTimers.delete(node);
        },320);
        parallaxSettleTimers.set(node,timer);
        schedule();
      };
      node.addEventListener("animationend",onRevealEnd);
      parallaxRevealListeners.set(node,onRevealEnd);
    });

    const resizeObserver = new ResizeObserver(scheduleMeasure);
    resizeObserver.observe(hero);
    update(smoothY);
    window.addEventListener("scroll",schedule,{ passive:true });
    window.addEventListener("resize",scheduleMeasure);

    return () => {
      observer.disconnect();
      parallaxObserver.disconnect();
      resizeObserver.disconnect();
      transitionObserver?.disconnect();
      window.removeEventListener("scroll",schedule);
      window.removeEventListener("resize",scheduleMeasure);
      if (frame) window.cancelAnimationFrame(frame);
      hero.removeAttribute("data-column-entry-armed");
      hero.removeAttribute("data-column-entry-ready");
      hero.removeAttribute("data-column-hero-ready");
      hero.style.removeProperty("--column-hero-progress");
      page.style.removeProperty("--column-hero-eased");
      parallaxNodes.forEach((node) => {
        const listener = parallaxRevealListeners.get(node);
        if (listener) node.removeEventListener("animationend",listener);
        const timer = parallaxSettleTimers.get(node);
        if (timer) window.clearTimeout(timer);
        node.removeAttribute("data-column-parallax-ready");
        node.removeAttribute("data-column-parallax-settling");
        node.style.removeProperty("--column-parallax-y");
      });
      sections.forEach((section) => {
        section.removeAttribute("data-column-motion-ready");
        section.removeAttribute("data-column-motion-active");
      });
    };
  },[desktop]);

  return null;
}
