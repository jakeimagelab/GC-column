"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { getText, type EquipmentContentItem, type SiteContent } from "@/content/site-content-types";
import { getTreatment, isTreatmentPageVisible } from "@/content/treatments";
import { getTreatmentDetail } from "@/content/treatments/index";
import { isVisualEditingMode } from "@/lib/motion";
import { EditableRichText } from "./EditableRichText";
import { ImageSlot } from "./ImageSlot";
import { useDesktopMotion } from "./motion/useDesktopMotion";
import styles from "./EquipmentCarousel.module.css";

type EquipmentCarouselProps = { items: EquipmentContentItem[]; content: SiteContent };
type EquipmentAction = "add" | "delete" | "moveBefore" | "moveAfter";

type EquipmentCardProps = {
  item: EquipmentContentItem;
  editMode?: boolean;
  onEdit?: (action: EquipmentAction, itemId: string) => void;
  itemCount: number;
};

function getCarouselScroll(viewport: HTMLDivElement, track: HTMLDivElement) {
  const first = track.firstElementChild?.getBoundingClientRect();
  const second = track.children[1]?.getBoundingClientRect();
  const distance = first && second ? second.left - first.left : first?.width ?? 0;
  return { distance, end: Math.max(0, viewport.scrollWidth - viewport.clientWidth) };
}

function EquipmentCard({ item, editMode = false, onEdit, itemCount }: EquipmentCardProps) {
  const editPrefix = `home.equipment.items.${item.id}`;
  const treatment = getTreatment(item.id);
  const detailPath = treatment && isTreatmentPageVisible(treatment.slug) && getTreatmentDetail(treatment.categorySlug, treatment.slug) ? treatment.detailPath : "";
  const relatedPath = treatment ? `/column/all?treatment=${encodeURIComponent(treatment.slug)}` : "";
  const cardContent = <>
    <div className={styles.imageWrap}>
      <ImageSlot className={styles.equipmentSlot} label="" alt="" editId={`${editPrefix}.image`} image={item.image} />
    </div>
    <b><EditableRichText id={`${editPrefix}.name`} value={item.name} /></b>
    <span><EditableRichText id={`${editPrefix}.desc`} value={item.desc} /></span>
    {detailPath ? <small data-edit-id="home.equipment.related" data-edit-type="text">시술 안내 보기 →</small> : null}
  </>;

  return (
    <article
      className={styles.card}
      data-carousel-card
      data-motion-item=""
      aria-label={`${item.name}: ${item.desc.replaceAll("\n", " ")}`}
      tabIndex={!detailPath ? 0 : undefined}
    >
      {detailPath
        ? <Link href={detailPath}>{cardContent}</Link>
        : <div className={styles.disabledCard} role="link" aria-disabled="true">{cardContent}</div>}
      {relatedPath ? <Link className={styles.relatedLink} href={relatedPath}>관련 칼럼 읽기 →</Link> : null}
      {editMode && onEdit ? (
        <div className={styles.editControls} data-dev-editor>
          <button type="button" data-edit-control onClick={() => onEdit("add", item.id)}>+ 장비 추가</button>
          <button type="button" data-edit-control onClick={() => onEdit("delete", item.id)} disabled={itemCount <= 1}>삭제</button>
          <button type="button" data-edit-control onClick={() => onEdit("moveBefore", item.id)} aria-label={`${item.name} 앞으로 이동`}>◀</button>
          <button type="button" data-edit-control onClick={() => onEdit("moveAfter", item.id)} aria-label={`${item.name} 뒤로 이동`}>▶</button>
        </div>
      ) : null}
    </article>
  );
}

export function EquipmentCarousel({ items, content }: EquipmentCarouselProps) {
  const [editMode, setEditMode] = useState(false);
  const canRotate = items.length > 5;
  const sectionRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const autoPauseUntilRef = useRef(0);
  const scrollEndTimer = useRef<number | undefined>(undefined);
  const dragState = useRef({ active: false, startX: 0, startScrollLeft: 0, moved: false });
  const preventClick = useRef(false);
  const [virtualIndex, setVirtualIndex] = useState(canRotate ? items.length : 0);
  const [step, setStep] = useState(0);
  const [transitioning, setTransitioning] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [displayIndex, setDisplayIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  const normalizedEditIndex = items.length ? ((virtualIndex % items.length) + items.length) % items.length : 0;
  const renderedEditItems = canRotate ? [items, items, items].flat() : items;

  useEffect(() => {
    const editing = isVisualEditingMode();
    setEditMode(editing);
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const desktop = useDesktopMotion();
  useEffect(() => {
    if (editMode || reducedMotion || !desktop) {
      setRevealing(false);
      return;
    }
    const section = sectionRef.current;
    if (!section) return;
    const play = () => setRevealing(true);
    if (!("IntersectionObserver" in window)) {
      play();
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      play();
    }, { threshold: 0.18 });
    observer.observe(section);
    return () => observer.disconnect();
  }, [desktop, editMode, reducedMotion]);

  useEffect(() => {
    setTransitioning(false);
    setVirtualIndex(canRotate ? items.length : 0);
  }, [canRotate, items.length]);

  useEffect(() => {
    if (!editMode) return;
    const track = trackRef.current;
    const viewport = viewportRef.current;
    if (!track || !viewport) return;
    const measure = () => {
      setStep(getCarouselScroll(viewport, track).distance || viewport.clientWidth);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    measure();
    return () => observer.disconnect();
  }, [editMode, renderedEditItems.length]);

  const updateManualPosition = useCallback(() => {
    if (editMode) return;
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;
    const { distance, end } = getCarouselScroll(viewport, track);
    const index = distance ? Math.round(viewport.scrollLeft / distance) : 0;
    setDisplayIndex((current) => current === index ? current : index);
    setCanScrollPrev(end > 2 && (canRotate || viewport.scrollLeft > 2));
    setCanScrollNext(end > 2 && (canRotate || viewport.scrollLeft < end - 2));
  }, [canRotate, editMode]);

  const handleScroll = () => {
    if (editMode) return;
    updateManualPosition();
    setScrolling(true);
    window.clearTimeout(scrollEndTimer.current);
    scrollEndTimer.current = window.setTimeout(() => setScrolling(false), 120);
  };

  useEffect(() => () => window.clearTimeout(scrollEndTimer.current), []);

  useEffect(() => {
    if (editMode) return;
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;
    viewport.scrollTo({ left: 0, behavior: "instant" });
    const observer = new ResizeObserver(updateManualPosition);
    observer.observe(viewport);
    observer.observe(track);
    const frame = window.requestAnimationFrame(updateManualPosition);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [editMode, items.length, updateManualPosition]);

  const moveManual = useCallback((delta: number, automatic = false) => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;
    const { distance, end } = getCarouselScroll(viewport, track);
    if (!distance || end <= 2) return;
    if (!automatic) autoPauseUntilRef.current = performance.now() + 1400;
    const position = viewport.scrollLeft;
    if (canRotate && (delta > 0 ? position >= end - 2 : position <= 2)) {
      viewport.scrollTo({ left: delta > 0 ? 0 : end, behavior: "instant" });
      return;
    }
    const left = (Math.round(position / distance) + delta) * distance;
    viewport.scrollTo({ left, behavior: reducedMotion ? "instant" : "smooth" });
  }, [canRotate, reducedMotion]);

  useEffect(() => {
    if (editMode || reducedMotion || dragging || !canRotate || !desktop) return;
    const section = sectionRef.current;
    const viewport = viewportRef.current;
    if (!section || !viewport) return;
    const timer = window.setInterval(() => {
      if (document.hidden || section.matches(":hover, :focus-within") || performance.now() < autoPauseUntilRef.current) return;
      const { top, bottom } = viewport.getBoundingClientRect();
      if (bottom > 0 && top < window.innerHeight) moveManual(1, true);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [canRotate, desktop, dragging, editMode, moveManual, reducedMotion]);

  const moveEdit = useCallback((delta: number) => {
    if (!canRotate || transitioning) return;
    setTransitioning(true);
    setVirtualIndex((current) => current + delta);
  }, [canRotate, transitioning]);

  const finishEditMove = () => {
    if (!canRotate) return;
    let next = virtualIndex;
    if (virtualIndex >= items.length * 2) next = virtualIndex - items.length;
    else if (virtualIndex <= 0) next = virtualIndex + items.length;
    setTransitioning(false);
    if (next !== virtualIndex) setVirtualIndex(next);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (editMode) return;
    autoPauseUntilRef.current = performance.now() + 1400;
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    dragState.current = { active: true, startX: event.clientX, startScrollLeft: event.currentTarget.scrollLeft, moved: false };
    setDragging(true);
  };

  const handlePointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragState.current.active && !event.currentTarget.hasPointerCapture(event.pointerId)) {
      dragState.current.active = false;
      setDragging(false);
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragState.current;
    if (!drag.active) return;
    const distance = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(distance) <= 4) return;
    if (!drag.moved) event.currentTarget.setPointerCapture(event.pointerId);
    drag.moved = true;
    event.currentTarget.scrollTo({ left: drag.startScrollLeft - distance, behavior: "instant" });
    event.preventDefault();
  };

  const finishPointerDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragState.current;
    if (!drag.active) return;
    drag.active = false;
    setDragging(false);
    autoPauseUntilRef.current = performance.now() + 1400;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (!drag.moved) return;
    preventClick.current = true;
    window.setTimeout(() => { preventClick.current = false; }, 0);
    const track = trackRef.current;
    if (!track) return;
    const { distance } = getCarouselScroll(event.currentTarget, track);
    if (!distance) return;
    const next = Math.round(event.currentTarget.scrollLeft / distance);
    event.currentTarget.scrollTo({ left: next * distance, behavior: reducedMotion ? "instant" : "smooth" });
  };

  const editEquipment = (action: EquipmentAction, itemId: string) => {
    window.dispatchEvent(new CustomEvent("glory:equipment-command", { detail: { action, itemId } }));
  };

  return (
    <section
      ref={sectionRef}
      id="equipment"
      data-scroll-world-scene
      className={`${styles.section} ${revealing ? styles.revealing : ""}`}
    >
      <div className={styles.band} data-scroll-world-layer="counter" />
      <div className={styles.heading} data-scroll-world-layer="copy">
        <div>
          <span data-edit-id="home.equipment.eyebrow" data-edit-type="text">{getText(content, "home.equipment.eyebrow")}</span>
          <h2><EditableRichText id="home.equipment.title" value={getText(content, "home.equipment.title")} /></h2>
        </div>
        <div>
          <span data-edit-id="home.equipment.guide" data-edit-type="text">{getText(content, "home.equipment.guide")}</span>
          <button type="button" data-edit-control onClick={() => editMode ? moveEdit(-1) : moveManual(-1)} aria-label="이전 장비" disabled={editMode ? !canRotate : !canScrollPrev}>‹</button>
          <button type="button" data-edit-control onClick={() => editMode ? moveEdit(1) : moveManual(1)} aria-label="다음 장비" disabled={editMode ? !canRotate : !canScrollNext}>›</button>
        </div>
      </div>
      <div
        className={`${styles.viewport} ${dragging ? styles.viewportDragging : ""} ${scrolling && !editMode ? styles.viewportScrolling : ""}`}
        ref={viewportRef}
        data-scroll-world-layer="depth"
        onScroll={handleScroll}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerDrag}
        onPointerCancel={finishPointerDrag}
        onWheel={() => { autoPauseUntilRef.current = performance.now() + 1400; }}
        onClickCapture={(event) => { if (preventClick.current) { event.preventDefault(); event.stopPropagation(); } }}
      >
        {editMode ? (
          <div
            ref={trackRef}
            className={`${styles.track} ${styles.editTrack} ${transitioning ? styles.moving : ""}`}
            style={{ "--equipment-x": `${step * virtualIndex * -1}px` } as CSSProperties}
            onTransitionEnd={finishEditMove}
          >
            {renderedEditItems.map((item, renderedIndex) => {
              const editableCopy = !canRotate || (renderedIndex >= items.length && renderedIndex < items.length * 2);
              return <EquipmentCard item={item} editMode={editableCopy} onEdit={editEquipment} itemCount={items.length} key={`${renderedIndex}-${item.id}`} />;
            })}
          </div>
        ) : (
          <div ref={trackRef} className={`${styles.track} ${styles.manualTrack}`}>
            {items.map((item) => <EquipmentCard item={item} itemCount={items.length} key={item.id} />)}
          </div>
        )}
      </div>
      <div className={styles.page}>{String((editMode ? normalizedEditIndex : displayIndex) + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}</div>
    </section>
  );
}
