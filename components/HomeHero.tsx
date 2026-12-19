"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { HeroSlide } from "@/content/site-content-types";
import { textEditProps } from "@/content/site-content-types";
import { isVisualEditingMode } from "@/lib/motion";
import { ImageSlot } from "./ImageSlot";
import { homeHeroEntryBootstrap, useHomeHeroEntry } from "./useHomeHeroEntry";
import styles from "./HomeHero.module.css";

type HomeHeroProps = { slides: HeroSlide[] };
type BoardHeroSlide = {
  id: string;
  eyebrow: string;
  title: string;
  titleStrong: string;
  description: string;
  backgroundLabel: string;
  backgroundAlt: string;
};

const scrollDistance = 700;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const segment = (value: number, start: number, end: number) => clamp((value - start) / (end - start));
const easeOutCubic = (value: number) => 1 - (1 - value) ** 3;

export function HomeHero({ slides }: HomeHeroProps) {
  const root = useRef<HTMLDivElement>(null);
  const [boardSlide, setBoardSlide] = useState<HeroSlide | null>(null);
  const current = boardSlide ?? slides[0];

  useLayoutEffect(() => {
    const scope = root.current?.closest<HTMLElement>("[data-home-intro]");
    if (!scope) return;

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

      const still = reduce.matches || isVisualEditingMode();
      const p = still ? 1 : clamp(window.scrollY / scrollDistance);
      scope.style.setProperty("--home-intro-distance", still ? "0px" : `${scrollDistance}px`);
      scope.style.setProperty("--home-intro-p", p.toFixed(3));
      scope.style.setProperty("--home-intro-header-pointer", p >= .60 ? "auto" : "none");
      scope.style.setProperty("--home-intro-cue", (.62 * (1 - segment(p, 0, .15))).toFixed(3));
      scope.style.setProperty("--home-intro-search-shift", `${-scrollDistance * (1 - p)}px`);
      reveal(scope, "--home-intro-logo", easeOutCubic(segment(p, .05, .30)));
      reveal(scope, "--home-intro-mobile-menu", easeOutCubic(segment(p, .25, .60)));
      items.forEach((item, index) => {
        const start = .25 + index * .035;
        reveal(item, "--home-intro-menu", easeOutCubic(segment(p, start, start + .2)));
      });
      reveal(scope, "--home-intro-side", easeOutCubic(segment(p, .55, .80)));
      reveal(scope, "--home-intro-search", easeOutCubic(segment(p, .60, .95)));

      // Restore the existing fixed header background as the intro leaves the viewport.
      const end = still ? 0 : scrollDistance;
      scope.style.setProperty("--home-intro-after", (still ? Number(window.scrollY > 0) : easeOutCubic(segment(window.scrollY, end, end + 120))).toFixed(3));
    }

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }

    function scheduleMeasure() {
      needsMeasure = true;
      schedule();
    }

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
    };
  }, []);

  useHomeHeroEntry(root, scrollDistance);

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

  const letters = Array.from(current.eyebrow);

  return (
    <div ref={root} className={styles.scene} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: homeHeroEntryBootstrap }} />
      <div className={styles.mediaLayer}>
        <div className={styles.mediaMotion}>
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
        </div>
        <div className={styles.heroShade} aria-hidden="true" />
      </div>
      <div className={styles.heroCopy}>
        <span className={styles.eyebrow}>
          <span className={styles.eyebrowText} {...textEditProps(`home.hero.slides.${current.id}.eyebrow`)}>{current.eyebrow}</span>
          <span className={styles.eyebrowAnimation} aria-hidden="true">
            {letters.map((letter, index) => (
              <span key={index} style={{ "--entry-letter-offset": `${(index - (letters.length - 1) / 2) * .4}em` } as CSSProperties}>{letter}</span>
            ))}
          </span>
        </span>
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
      <div className={styles.scrollCue} aria-hidden="true"><span>SCROLL</span><div className={styles.cueLineEntry}><i /></div></div>
    </div>
  );
}
