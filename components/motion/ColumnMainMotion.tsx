"use client";

import { useEffect } from "react";
import { useDesktopMotion } from "./useDesktopMotion";
import { isVisualEditingMode } from "@/lib/motion";

const clamp = (value:number) => Math.min(1,Math.max(0,value));

export function ColumnMainMotion() {
  const desktop = useDesktopMotion();
  useEffect(() => {
    if (!desktop) return;
    const page = document.querySelector<HTMLElement>("[data-column-page]");
    if (!page) return;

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
    let viewportHeight = window.innerHeight;
    let distanceScale = window.innerWidth <= 640 ? .5 : 1;

    if (disabled) {
      page.setAttribute("data-motion-disabled","");
      sections.forEach((section) => section.setAttribute("data-column-motion-active",""));
      return () => {
        page.removeAttribute("data-motion-disabled");
      };
    }

    const measure = () => {
      viewportHeight = window.innerHeight;
      distanceScale = window.innerWidth <= 640 ? .5 : 1;
      needsMeasure = false;
    };

    const update = (scrollY: number) => {
      if (needsMeasure) measure();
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

    update(smoothY);
    window.addEventListener("scroll",schedule,{ passive:true });
    window.addEventListener("resize",scheduleMeasure);

    return () => {
      observer.disconnect();
      parallaxObserver.disconnect();
      window.removeEventListener("scroll",schedule);
      window.removeEventListener("resize",scheduleMeasure);
      if (frame) window.cancelAnimationFrame(frame);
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
