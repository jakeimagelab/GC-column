"use client";

import Image from "next/image";
import { useRef, useState, type PointerEvent } from "react";
import { ClinicMapGuide, clinicMapCanvasSource } from "./ClinicMapGuide";
import styles from "./HomeMobile.module.css";

type Point = { x: number; y: number };
type View = Point & { scale: number };
const initialView = { x: 0, y: 0, scale: 1 };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const limitScale = (scale: number) => Math.max(1, Math.min(4, scale));

export function HomeMobileMap({ src, alt }: { src: string; alt: string }) {
  const box = useRef<HTMLDivElement>(null);
  const points = useRef(new Map<number, Point>());
  const view = useRef<View>(initialView);
  const tapStart = useRef<Point | null>(null);
  const lastTap = useRef<(Point & { time: number }) | null>(null);
  const [display, setDisplay] = useState({ ...initialView, animated: false });

  function update(next: View, animated: boolean) {
    const element = box.current;
    if (!element) return;

    view.current = {
      scale: next.scale,
      x: Math.max(element.clientWidth * (1 - next.scale), Math.min(0, next.x)),
      y: Math.max(element.clientHeight * (1 - next.scale), Math.min(0, next.y)),
    };
    setDisplay({ ...view.current, animated });
  }

  function zoom(scale: number, from: Point, to = from, animated = true) {
    const nextScale = limitScale(scale);
    const ratio = nextScale / view.current.scale;
    update({
      scale: nextScale,
      x: to.x - (from.x - view.current.x) * ratio,
      y: to.y - (from.y - view.current.y) * ratio,
    }, animated);
  }

  function zoomCenter(factor: number) {
    if (box.current) {
      zoom(view.current.scale * factor, { x: box.current.clientWidth / 2, y: box.current.clientHeight / 2 });
    }
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || points.current.size >= 2) return;
    const position = point(event);
    points.current.set(event.pointerId, position);
    tapStart.current = points.current.size === 1 ? position : null;
    if (points.current.size > 1) lastTap.current = null;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const previous = points.current.get(event.pointerId);
    if (!previous) return;

    const current = point(event);
    const other = [...points.current].find(([id]) => id !== event.pointerId)?.[1];
    points.current.set(event.pointerId, current);
    if (tapStart.current && distance(current, tapStart.current) > 10) tapStart.current = null;

    if (other) {
      const previousDistance = distance(previous, other);
      if (previousDistance > 0) {
        zoom(view.current.scale * distance(current, other) / previousDistance, middle(previous, other), middle(current, other), false);
      }
    } else if (view.current.scale > 1) {
      update({ ...view.current, x: view.current.x + current.x - previous.x, y: view.current.y + current.y - previous.y }, false);
    }
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (!points.current.delete(event.pointerId)) return;

    const position = point(event);
    if (event.type === "pointerup" && tapStart.current && distance(position, tapStart.current) <= 10) {
      const now = Date.now();
      const previousTap = lastTap.current;
      if (previousTap && now - previousTap.time < 300 && distance(position, previousTap) < 30) {
        zoom(view.current.scale > 1.5 ? 1 : 2.2, position);
        lastTap.current = null;
      } else {
        lastTap.current = { ...position, time: now };
      }
    } else {
      lastTap.current = null;
    }
    tapStart.current = null;
  }

  return <>
    <div className={styles.facilityMap}>
      <div
        ref={box}
        className={styles.mapSurface}
        data-zoomed={display.scale > 1}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      >
        <Image
          src={clinicMapCanvasSource(src)}
          alt={alt}
          fill
          unoptimized
          draggable={false}
          sizes="min(390px, calc(100vw - 40px))"
          className={display.animated ? styles.mapZoomTransition : undefined}
          style={{ transform: `translate(${display.x}px, ${display.y}px) scale(${display.scale})` }}
        />
      </div>
      <ClinicMapGuide src={src} compact />
      <div className={styles.mapControls} onPointerDown={(event) => event.stopPropagation()}>
        <button type="button" aria-label="지도 확대" disabled={display.scale >= 4} onClick={() => zoomCenter(1.5)}>+</button>
        <button type="button" aria-label="지도 축소" disabled={display.scale <= 1} onClick={() => zoomCenter(1 / 1.5)}>−</button>
      </div>
    </div>
    <p className={styles.mapHint}>두 손가락으로 확대 · 두 번 탭하면 크게</p>
  </>;
}
