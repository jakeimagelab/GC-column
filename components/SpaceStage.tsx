"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { getImage, getText, type ImageContentEntry, type SiteContent } from "@/content/site-content-types";
import { renderRichText } from "./EditableRichText";
import styles from "./SpaceStage.module.css";

// PC (1024px+) clinic space stage: docs/mockups/home/11-home-space-scroll.html.
// Outside to inside: the next photo waits small (42%) to the right of the large
// one, bottoms aligned. Scrolling grows it into the large spot over the current
// photo while the one after it slides in from off screen to the small spot.

const ROOMS = ["exterior", "lounge", "laser", "consult", "powder", "treatment"] as const;
// Extra scroll spent panning down the tall exterior photo before the next photo.
const PAN = 1.6;
// Size of the waiting photo, and its gaps (beside the large photo / off screen).
const SMALL = .42;
const SMALL_GAP = 44;
const ENTER_GAP = 90;

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const smooth = (t: number) => t * t * (3 - 2 * t);

function hasImage(content: SiteContent, id: string): boolean {
  const entry = content[id];
  return Boolean(entry && !Array.isArray(entry) && typeof entry === "object" && "type" in entry && entry.type === "image" && (entry as ImageContentEntry).src);
}

export function SpaceStage({ content }: { content: SiteContent }) {
  const sectionRef = useRef<HTMLElement>(null);
  const rooms = ROOMS.map((room, index) => {
    // The exterior has a PC-only photo (sign of the neighbouring clinic cropped out).
    const imageId = index === 0 && hasImage(content, "home.gallery.exteriorDesktop") ? "home.gallery.exteriorDesktop" : `home.gallery.${room}`;
    return { room, image: getImage(content, imageId), name: getText(content, `home.gallery.room.${room}`) };
  });
  const count = rooms.length;

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const photos = Array.from(section.querySelectorAll<HTMLElement>("[data-space-photo]"));
    const names = Array.from(section.querySelectorAll<HTMLElement>("[data-space-name]"));
    const number = section.querySelector<HTMLElement>("[data-space-number]");
    const frameBox = section.querySelector<HTMLElement>("[data-space-frame]");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    const draw = () => {
      frame = 0;
      const step = Math.max(1, (section.offsetHeight - window.innerHeight) / (count + PAN));
      const p = -section.getBoundingClientRect().top / step;
      const v = clamp((p - .1) / 1.85);
      // Reduced motion shows the bottom of the exterior (the clinic sign) straight away.
      const pan = still.matches ? 1 : .5 * v + .5 * smooth(v);
      const f = clamp(p - PAN - .5, 0, count - 1);
      const k = Math.floor(f);
      const g = still.matches ? Math.round(f) : k + smooth(clamp((f - k - .2) / .6));
      const width = frameBox?.clientWidth ?? 0;
      const height = frameBox?.clientHeight ?? 0;
      photos.forEach((photo, i) => {
        // t: 0 = small spot on the right, 1 = large spot.
        // u: 0 = off screen to the right, 1 = arrived at the small spot.
        const t = i ? clamp(g - i + 1) : 1;
        const u = i ? smooth(clamp(g - i + 2)) : 1;
        const scale = SMALL + (1 - SMALL) * t;
        const x = (1 - t) * (width + SMALL_GAP) + (1 - u) * (width * SMALL + ENTER_GAP);
        const y = (1 - t) * height * (1 - SMALL);
        photo.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
        photo.style.visibility = g - i < 1 && u > 0 ? "visible" : "hidden";
        const image = photo.firstElementChild as HTMLElement | null;
        if (image && !i) image.style.transform = `translateY(${-pan * Math.max(0, image.offsetHeight - height)}px)`;
      });
      names.forEach((name, i) => {
        const a = Math.abs(i - g);
        name.style.opacity = String(clamp(1 - a * 2.4));
        name.style.transform = `translateY(${(i - g) * 30}px)`;
        name.style.visibility = a < .42 ? "visible" : "hidden";
      });
      if (number) number.textContent = String(Math.round(g) + 1).padStart(2, "0");
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(draw);
    };

    draw();
    const firstImage = section.querySelector("img");
    firstImage?.addEventListener("load", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    still.addEventListener("change", schedule);
    document.fonts?.ready.then(schedule);
    return () => {
      firstImage?.removeEventListener("load", schedule);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      still.removeEventListener("change", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [count]);

  return (
    <section ref={sectionRef} className={styles.section} aria-label={getText(content, "home.gallery.title").replaceAll("**", "").replace(/\s*\n\s*/g, " ")} style={{ "--space-count": count + PAN } as CSSProperties}>
      <div className={styles.stage}>
        <div className={styles.photo} data-space-frame>
          {rooms.map(({ room, image, name }, index) => (
            <div data-space-photo style={{ zIndex: index }} key={room}>
              {image.src ? (
                // eslint-disable-next-line @next/next/no-img-element -- the exterior keeps its natural height so it can pan; others fill a 3:2 frame
                <img className={index === 0 ? styles.tall : undefined} src={image.src} alt={image.alt || `글로리의원 ${name}`} loading="lazy" decoding="async" />
              ) : null}
            </div>
          ))}
        </div>
        <div className={styles.heading}>
          <small>{getText(content, "home.gallery.eyebrow")}</small>
          <h2>{renderRichText(getText(content, "home.gallery.title"))}</h2>
        </div>
        <div className={styles.names}>
          <div className={styles.number} aria-hidden="true"><span data-space-number>01</span><i>/ {String(count).padStart(2, "0")}</i></div>
          {rooms.map(({ room, name }) => <h3 data-space-name key={room}>{name}</h3>)}
        </div>
      </div>
    </section>
  );
}
