"use client";

import Link from "next/link";
import { useEffect } from "react";
import { getText, textEditProps } from "@/content/site-content-types";
import { ButtonLink } from "./ButtonLink";
import { ColumnSearch, type ColumnSearchProps } from "./ColumnSearch";
import styles from "./ColumnMasthead.module.css";

type ColumnMastheadProps = Pick<ColumnSearchProps, "columns" | "content" | "faqIndex" | "treatments">;

// Geometry from docs/mockups/column/10-column-main-scroll.html.
// w1/w2: start x/y of the two title words. s: search start top/height. e: docked search width/height.
const PC = { size: 168, base: 1440, w1: [100, 196], w2: [280, 364], s: [700, 84], e: [520, 42] } as const;
const MO = { size: 84, base: 360, w1: [22, 132], w2: [74, 216], s: [488, 60], e: [38, 38] } as const;
const MOBILE_QUERY = "(max-width: 640px)";

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (t: number) => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

export function ColumnMasthead(props: ColumnMastheadProps) {
  const { content } = props;
  const titleTop = getText(content, "column.cover.titleTop");
  const titleBottom = getText(content, "column.cover.titleBottom");

  useEffect(() => {
    const page = document.querySelector<HTMLElement>("[data-column-page]");
    const hero = document.querySelector<HTMLElement>("[data-masthead-hero]");
    const top = document.querySelector<HTMLElement>("[data-masthead-top]");
    const logo = document.querySelector<HTMLElement>("[data-masthead-logo]");
    const nav = document.querySelector<HTMLElement>("[data-masthead-nav]");
    const w1 = document.querySelector<HTMLElement>('[data-masthead-word="1"]');
    const w2 = document.querySelector<HTMLElement>('[data-masthead-word="2"]');
    const search = document.querySelector<HTMLElement>("[data-masthead-search]");
    const keywords = document.querySelector<HTMLElement>("[data-masthead-keywords]");
    const fades = Array.from(document.querySelectorAll<HTMLElement>("[data-masthead-fade]"));
    if (!page || !hero || !top || !logo || !nav || !w1 || !w2 || !search) return;

    const mobileQuery = window.matchMedia(MOBILE_QUERY);
    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    const draw = () => {
      frame = 0;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const mobile = mobileQuery.matches;
      const reduced = reducedQuery.matches;
      const m = mobile ? MO : PC;
      const heroRect = hero.getBoundingClientRect();
      const bar = top.offsetHeight;
      const y = Math.max(0, -heroRect.top);
      const end = Math.max(1, heroRect.height - bar);
      const k = Math.min(1, vw / m.base);
      const ox = mobile ? 0 : Math.max(0, (vw - 1440) / 2);
      const startSize = m.size * k;
      const logoRect = logo.getBoundingClientRect();
      const navRect = nav.getBoundingClientRect();
      const logoSize = parseFloat(getComputedStyle(logo).fontSize) || 23;

      page.style.setProperty("--masthead-k", k.toFixed(4));
      page.style.setProperty("--masthead-ox", `${ox}px`);

      // Reduced motion: the hero scrolls normally, then switches to the top bar at once.
      const docked = y >= m.s[0] - bar;
      const p = reduced ? Number(docked) : clamp(y / end);
      const t = ease(p);
      const scale = lerp(1, logoSize / startSize, t);
      const x1 = m.w1[0] * k + ox;
      const scrollShift = reduced && !docked ? y : 0;
      w1.style.fontSize = w2.style.fontSize = `${startSize}px`;
      const w1x = lerp(x1, logoRect.left, t);
      w1.style.transform = `translate(${w1x}px,${lerp(m.w1[1] - scrollShift, logoRect.top, t)}px) scale(${scale})`;
      // Column catches up with the right edge of Glory's first, so the words never overlap.
      const u = ease(clamp(t / .72));
      const right = w1x + w1.offsetWidth * scale + startSize * scale * .26;
      w2.style.transform = `translate(${lerp(m.w2[0] * k + ox, right, u)}px,${lerp(m.w2[1] - scrollShift, logoRect.top, t)}px) scale(${scale})`;
      const logoOpacity = reduced ? Number(docked) : clamp((p - .94) / .06);
      logo.style.opacity = String(logoOpacity);
      w1.style.opacity = w2.style.opacity = String(1 - logoOpacity);
      top.toggleAttribute("data-on", p >= 1);
      // Docked: the faded title words sit over the logo, so let clicks reach the logo link.
      w1.style.pointerEvents = w2.style.pointerEvents = p >= 1 ? "none" : "";
      fades.forEach((node) => { node.style.opacity = reduced ? "1" : String(clamp(1 - p / .4)); });

      // Search: hangs on the dark/light boundary, then shrinks into the top bar.
      const q = reduced ? Number(docked) : ease(clamp((y - (end - 150)) / 150));
      const expanded = mobile && q >= 1 && search.hasAttribute("data-expanded");
      const x0 = mobile ? 20 : Math.max(48, (vw - 960) / 2);
      const w0 = vw - 2 * x0;
      const side = Math.max(logoRect.right, vw - navRect.left);
      const ew = mobile ? m.e[0] : Math.max(220, Math.min(m.e[0], vw - 2 * side - 48));
      const xe = mobile ? navRect.left - 8 - ew : (vw - ew) / 2;
      const qw = clamp(q * 1.7);
      let left = lerp(x0, xe, qw);
      let width = lerp(w0, ew, qw);
      let height = lerp(m.s[1], m.e[1], q);
      let topY = lerp(heroRect.top + m.s[0], (bar - m.e[1]) / 2, q);
      if (expanded) {
        left = 12;
        width = vw - 24;
        height = 40;
        topY = (bar - 40) / 2;
      }
      search.style.left = `${left}px`;
      search.style.top = `${topY}px`;
      search.style.width = `${width}px`;
      search.style.height = `${height}px`;
      search.style.background = `rgb(${lerp(255, 63, q)},${lerp(255, 55, q)},${lerp(255, 50, q)})`;
      search.style.borderColor = `rgba(243,235,226,${.28 * q})`;
      search.style.boxShadow = `0 18px 50px rgba(40,25,15,${.16 * (1 - q)})`;
      search.style.setProperty("--q", q.toFixed(4));
      search.style.setProperty("--sa", clamp(1 - q * 4).toFixed(4));
      search.style.setProperty("--sb", expanded ? "1" : clamp(q * 2.5 - 1.2).toFixed(4));
      search.style.setProperty("--box-bottom", `${Math.max(0, topY + height)}px`);
      search.style.setProperty("--viewport-height", `${vh}px`);
      search.dataset.stage = q >= .5 ? "b" : "a";
      search.toggleAttribute("data-collapsed", mobile && q >= .5 && !expanded);
      if (keywords) keywords.style.opacity = reduced ? "1" : String(1 - q);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(draw);
    };

    draw();
    const attributes = new MutationObserver(schedule);
    attributes.observe(search, { attributes: true, attributeFilter: ["data-expanded"] });
    const resize = new ResizeObserver(schedule);
    resize.observe(hero);
    resize.observe(nav);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    mobileQuery.addEventListener("change", schedule);
    reducedQuery.addEventListener("change", schedule);
    document.fonts?.ready.then(schedule);
    page.setAttribute("data-masthead-ready", "");
    return () => {
      attributes.disconnect();
      resize.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      mobileQuery.removeEventListener("change", schedule);
      reducedQuery.removeEventListener("change", schedule);
      if (frame) window.cancelAnimationFrame(frame);
      page.removeAttribute("data-masthead-ready");
    };
  }, []);

  return (
    <>
      <header className={styles.top} data-masthead-top>
        <Link href="/column" className={styles.logo} data-masthead-logo aria-hidden="true" tabIndex={-1} onClick={(event) => {
          // This is the column main page: back to the top instead of reloading it.
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
          window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }}>
          {titleTop}&apos;s <i>{titleBottom}</i>
        </Link>
        <nav className={styles.nav} aria-label="칼럼 메뉴" data-masthead-nav>
          <ButtonLink href="/column" variant="lightOutline" className={styles.navLink}>칼럼 목록</ButtonLink>
          <ButtonLink href="/" variant="lightOutline" className={`${styles.navLink} ${styles.homepage}`}>
            {getText(content, "common.header.homepage")}
          </ButtonLink>
        </nav>
      </header>

      <h1 className={styles.title}>
        <span className={styles.word} data-masthead-word="1"><span {...textEditProps("column.cover.titleTop")}>{titleTop}</span>&apos;s</span>{" "}
        <span className={`${styles.word} ${styles.wordAccent}`} data-masthead-word="2"><span {...textEditProps("column.cover.titleBottom")}>{titleBottom}</span></span>
      </h1>

      <section className={styles.hero} data-masthead-hero aria-label={getText(content, "column.cover.kicker")}>
        <p className={styles.eyebrow} data-masthead-fade {...textEditProps("column.cover.eyebrow")}>{getText(content, "column.cover.eyebrow")}</p>
        <p className={styles.intro} data-masthead-fade {...textEditProps("column.cover.intro")}>{getText(content, "column.cover.intro")}</p>
        <span className={styles.cue} data-masthead-fade aria-hidden="true">SCROLL</span>
        <div id="column-search-anchor" className={styles.anchor} aria-hidden="true"><span id="search" /></div>
      </section>

      <ColumnSearch {...props} variant="masthead" />
    </>
  );
}
