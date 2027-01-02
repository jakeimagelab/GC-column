"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowUpIcon } from "@heroicons/react/24/outline";
import styles from "./ScrollToTopButton.module.css";

export function ScrollToTopButton() {
  const pathname = usePathname();
  // The column editor (docs/mockups/admin/20-editor-ghost) has no TOP button.
  const isSiteSettings = pathname === "/admin/settings" || pathname.startsWith("/admin/promo/") || pathname === "/admin/promo" || /^\/admin\/columns\/[^/]+\/edit$/.test(pathname);
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);

  useEffect(() => {
    // The promo page shows only what its mockup has. Looked up in the page: on
    // its own host the address is "/", the same as the home page.
    if (isSiteSettings || document.querySelector("[data-promo-page]")) return;
    const mobileHome = pathname === "/" ? window.matchMedia("(max-width: 767px)") : null;
    let frame = 0;
    const update = () => {
      frame = 0;
      const next = window.scrollY > window.innerHeight;
      if (next === visibleRef.current) return;
      visibleRef.current = next;
      setVisible(next);
    };
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(update);
    };
    const stop = () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };
    const sync = () => {
      stop();
      if (mobileHome?.matches) {
        visibleRef.current = false;
        setVisible(false);
        return;
      }
      update();
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", schedule);
    };
    sync();
    mobileHome?.addEventListener("change", sync);
    return () => {
      stop();
      mobileHome?.removeEventListener("change", sync);
    };
  }, [pathname, isSiteSettings]);

  if (isSiteSettings) return null;

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  return (
    <button
      type="button"
      className={`${styles.button} ${visible ? styles.visible : ""}`}
      aria-label="맨 위로"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={scrollToTop}
    >
      <ArrowUpIcon aria-hidden="true" />
      <span>TOP</span>
    </button>
  );
}
