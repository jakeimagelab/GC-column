"use client";

import { useEffect, useRef } from "react";
import { montserratMedium, montserratSemibold } from "@/app/fonts";
import pageStyles from "@/components/promo/promo.module.css";
import canvasStyles from "../canvas.module.css";
import { PROMO_CANVAS_ID, PROMO_FRAME_READY } from "../promoFrameIds";

// An empty document with the page's own width, fonts and styles. The editor
// around it draws PromoPage in here (a React portal), so both share one state.
export function PromoFrame() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const canvas = document.createElement("div");
    canvas.id = PROMO_CANVAS_ID;
    host.current?.append(canvas);
    window.parent.postMessage(PROMO_FRAME_READY, window.location.origin);
    return () => canvas.remove();
  }, []);
  // Naming the classes keeps the stylesheets and fonts loaded in this document.
  return <div ref={host} data-editor-frame data-styles={[pageStyles.page, canvasStyles.canvas, montserratMedium.className, montserratSemibold.className].join(" ")} />;
}
