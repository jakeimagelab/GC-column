"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { HeroSlide, ImageContentEntry } from "@/content/site-content-types";
import { textEditProps } from "@/content/site-content-types";
import { isVisualEditingMode } from "@/lib/motion";
import { ImageSlot } from "./ImageSlot";
import { homeHeroEntryBootstrap, homeHeroNoScriptStyles, useHomeHeroEntry } from "./useHomeHeroEntry";
import styles from "./HomeHero.module.css";

type HomeHeroProps = {
  slides: HeroSlide[];
  introImage: ImageContentEntry;
  introTitle: string;
};
type BoardHeroSlide = {
  id: string;
  eyebrow: string;
  title: string;
  titleStrong: string;
  description: string;
  backgroundLabel: string;
  backgroundAlt: string;
};

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const segment = (value: number, start: number, end: number) => clamp((value - start) / (end - start));
const smoothstep = (value: number) => value * value * (3 - 2 * value);

export function HomeHero({ slides, introImage, introTitle }: HomeHeroProps) {
  const root = useRef<HTMLDivElement>(null);
  const [boardSlide, setBoardSlide] = useState<HeroSlide | null>(null);
  const current = boardSlide ?? slides[0];

  useLayoutEffect(() => {
    const scope = root.current?.closest<HTMLElement>("[data-home-intro]");
    if (!scope) return;

    const introStyle = window.getComputedStyle(scope);
    const openingDistance = Number.parseFloat(introStyle.getPropertyValue("--home-intro-opening-distance")) || 1400;
    const scrollDistance = Number.parseFloat(introStyle.getPropertyValue("--home-intro-reveal-distance")) || 1200;
    const introDistance = openingDistance + scrollDistance;
    const nav = scope.querySelector<HTMLElement>("[data-home-intro-nav]");
    const items = Array.from(nav?.children ?? []) as HTMLElement[];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let needsMeasure = false;

    function measure() {
      if (!nav) return;

      items.forEach((item) => item.style.setProperty("--home-intro-menu", "1"));
      const rect = nav.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const offsets = items.map((item) => {
        const bounds = item.getBoundingClientRect();
        return { item, offset: center - (bounds.left + bounds.width / 2) };
      });
      offsets.forEach(({ item, offset }) => item.style.setProperty("--home-intro-menu-offset", `${offset}px`));
    }

    function reveal(element: HTMLElement, name: string, amount: number) {
      element.style.setProperty(name, amount.toFixed(3));
      element.style.setProperty(`${name}-visibility`, amount > 0 ? "visible" : "hidden");
    }

    function update() {
      frame = 0;
      if (needsMeasure) {
        needsMeasure = false;
        measure();
      }
      if (!scope) return;

      const still = reduce.matches || isVisualEditingMode() || scope.hasAttribute("data-home-intro-fallback");
      const y = Math.max(0, window.scrollY);
      const opening = still ? 1 : clamp(y / openingDistance);
      const dissolve = segment(opening, .08, .96);
      const p = still ? 1 : clamp((y - openingDistance) / scrollDistance);
      scope.toggleAttribute("data-home-intro-animated", !still);
      scope.style.setProperty("--home-intro-distance", still ? "0px" : `${introDistance}px`);
      scope.style.setProperty("--home-intro-opening", opening.toFixed(3));
      reveal(scope, "--home-intro-opening-opacity", 1 - smoothstep(dissolve));
      scope.style.setProperty("--home-intro-opening-text", (1 - smoothstep(segment(opening, .18, .52))).toFixed(3));
      reveal(scope, "--home-intro-second-copy", smoothstep(segment(opening, .42, .92)));
      scope.style.setProperty("--home-intro-title-progress", smoothstep(segment(opening, .42, .82)).toFixed(3));
      scope.style.setProperty("--home-intro-strong-progress", smoothstep(segment(opening, .54, .94)).toFixed(3));
      scope.style.setProperty("--home-intro-description-progress", smoothstep(segment(opening, .72, 1)).toFixed(3));
      scope.style.setProperty("--home-intro-p", p.toFixed(3));
      scope.style.setProperty("--home-intro-header-pointer", p >= .60 ? "auto" : "none");
      scope.style.setProperty("--home-intro-cue", (.62 * (1 - segment(p, 0, .15))).toFixed(3));
      scope.style.setProperty("--home-intro-search-shift", still ? "0px" : `${-Math.max(0, introDistance - y)}px`);
      reveal(scope, "--home-intro-logo", smoothstep(segment(p, .05, .30)));
      reveal(scope, "--home-intro-mobile-menu", smoothstep(segment(p, .25, .60)));
      items.forEach((item, index) => {
        const start = .25 + index * .035;
        reveal(item, "--home-intro-menu", smoothstep(segment(p, start, start + .2)));
      });
      reveal(scope, "--home-intro-side", smoothstep(segment(p, .55, .80)));
      reveal(scope, "--home-intro-search", smoothstep(segment(p, .60, .95)));

      // Restore the existing fixed header background as the intro leaves the viewport.
      const end = still ? 0 : introDistance;
      scope.style.setProperty("--home-intro-after", (still ? Number(window.scrollY > 0) : smoothstep(segment(window.scrollY, end, end + 120))).toFixed(3));
    }

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }

    function scheduleMeasure() {
      needsMeasure = true;
      schedule();
    }

    scope.setAttribute("data-home-intro-ready", "");
    measure();
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", scheduleMeasure);
    reduce.addEventListener("change", scheduleMeasure);

    const resize = new ResizeObserver(scheduleMeasure);
    if (nav) resize.observe(nav);
    items.forEach((item) => resize.observe(item));
    const editor = new MutationObserver(scheduleMeasure);
    editor.observe(document.body, { attributes: true, attributeFilter: ["class"] });

    let mounted = true;
    void document.fonts.ready.then(() => { if (mounted) scheduleMeasure(); });

    return () => {
      mounted = false;
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", scheduleMeasure);
      reduce.removeEventListener("change", scheduleMeasure);
      resize.disconnect();
      editor.disconnect();
      window.cancelAnimationFrame(frame);
      items.forEach((item) => {
        item.style.removeProperty("--home-intro-menu");
        item.style.removeProperty("--home-intro-menu-visibility");
        item.style.removeProperty("--home-intro-menu-offset");
      });
      Array.from(scope.style).filter((name) => name.startsWith("--home-intro-")).forEach((name) => scope.style.removeProperty(name));
      scope.removeAttribute("data-home-intro-ready");
      scope.removeAttribute("data-home-intro-animated");
    };
  }, []);

  useHomeHeroEntry(root);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("content-board-preview") !== "1") return;
    const sync = (event: Event) => {
      const first = (event as CustomEvent<{ slides?: BoardHeroSlide[] }>).detail?.slides?.[0];
      if (!first) return;
      setBoardSlide({
        id: first.id,
        type: "image",
        bgImage: {
          type: "bgImage",
          src: null,
          label: first.backgroundLabel,
          alt: first.backgroundAlt,
          zoom: 100,
          focusX: 50,
          focusY: 50,
        },
        eyebrow: first.eyebrow,
        title: first.title,
        titleStrong: first.titleStrong,
        description: first.description,
      });
    };
    window.addEventListener("glory:content-board-hero-sync", sync);
    return () => window.removeEventListener("glory:content-board-hero-sync", sync);
  }, []);

  useEffect(() => {
    const announce = () => {
      if (current) window.dispatchEvent(new CustomEvent("glory:hero-state", {
        detail: { index: 0, count: 1, slideId: current.id },
      }));
    };
    window.addEventListener("glory:hero-request-state", announce);
    announce();
    return () => window.removeEventListener("glory:hero-request-state", announce);
  }, [current]);

  if (!current) return null;

  return (
    <div ref={root} className={`${styles.scene} ${styles.entryPending}`} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: homeHeroEntryBootstrap }} />
      <noscript><style>{homeHeroNoScriptStyles}</style></noscript>
      <div className={styles.openingLayer}>
        <div className={styles.mediaLayer}>
          <div className={styles.mediaMotion}>
            <ImageSlot
              className={styles.openingPhoto}
              label=""
              alt=""
              variant="dark"
              align="end"
              editId="home.intro.sceneImage"
              image={introImage}
              priority
              sizes="100vw"
            />
          </div>
          <div className={styles.openingShade} aria-hidden="true" />
        </div>
        <div className={styles.openingCopy}>
          <p className={styles.titleMask}>
            <span className={styles.openingTitle} {...textEditProps("home.intro.title")}>
              {introTitle.split(/(피부고민|글로리)/).map((part, index) => (
                index % 2 === 1 ? <span key={index} className={styles.openingEmphasis}>{part}</span> : part
              ))}
            </span>
          </p>
        </div>
      </div>
      <div className={styles.primaryLayer}>
        <div className={styles.mediaLayer}>
          <ImageSlot
            className={styles.heroMedia}
            label=""
            alt=""
            variant="dark"
            align="end"
            editId={`home.hero.slides.${current.id}.bgImage`}
            image={current.bgImage}
            priority
            sizes="100vw"
          />
          <div className={styles.heroShade} aria-hidden="true" />
        </div>
        <div className={styles.heroCopy}>
          <h1 id="home-intro-title">
            <span className={styles.titleMask}>
              <span className={styles.titleLine} {...textEditProps(`home.hero.slides.${current.id}.title`)}>{current.title}</span>
            </span>
            <span className={styles.titleMask}>
              <b {...textEditProps(`home.hero.slides.${current.id}.titleStrong`)}>{current.titleStrong}</b>
            </span>
          </h1>
          <p {...textEditProps(`home.hero.slides.${current.id}.description`)}>{current.description}</p>
        </div>
      </div>
      <div className={styles.scrollCue} aria-hidden="true"><span>SCROLL</span><div className={styles.cueLineEntry}><i /></div></div>
    </div>
  );
}
