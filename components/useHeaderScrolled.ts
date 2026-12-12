"use client";

import { useEffect, useState } from "react";

export function useHeaderScrolled(disabledQuery?: string) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const disabled = disabledQuery ? window.matchMedia(disabledQuery) : null;
    const onScroll = () => setScrolled(window.scrollY > 0);
    const sync = () => {
      window.removeEventListener("scroll", onScroll);
      if (disabled?.matches) {
        setScrolled(false);
      } else {
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
      }
    };

    sync();
    disabled?.addEventListener("change", sync);
    return () => {
      window.removeEventListener("scroll", onScroll);
      disabled?.removeEventListener("change", sync);
    };
  }, [disabledQuery]);

  return scrolled;
}
