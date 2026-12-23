"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { getImage, getText, textEditProps, type SiteContent } from "@/content/site-content-types";
import { isVisualEditingMode } from "@/lib/motion";
import { EditableRichText } from "./EditableRichText";
import { ImageSlot } from "./ImageSlot";
import { SpaceStage } from "./SpaceStage";
import { useDesktopMotion } from "./motion/useDesktopMotion";
import styles from "./FacilityGallery.module.css";

type FacilityGalleryProps = { content: SiteContent };
const roomKeys = ["exterior", "lounge", "laser", "consult", "powder", "treatment"] as const;

export function FacilityGallery({ content }: FacilityGalleryProps) {
  const [index, setIndex] = useState(1);
  const [modalIndex, setModalIndex] = useState<number | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [boardPreview, setBoardPreview] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [rotationActive, setRotationActive] = useState(false);
  const [dragging, setDragging] = useState(false);
  const modalTouchStart = useRef<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const stageDrag = useRef({
    active: false,
    startX: 0,
    distance: 0,
    moved: false,
    frame: 0,
  });
  const suppressStageClick = useRef(false);
  const bandRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLElement>(null);
  const roomName = (roomIndex: number) => getText(content, `home.gallery.room.${roomKeys[roomIndex]}`);
  const roomImage = (roomIndex: number) => getImage(content, `home.gallery.${roomKeys[roomIndex]}`);
  const rotating = rotationActive && !editMode && !reducedMotion && !dragging;

  useEffect(() => {
    const editing = isVisualEditingMode();
    setEditMode(editing);
    setBoardPreview(new URLSearchParams(window.location.search).get("content-board-preview") === "1");
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!rotating || roomKeys.length <= 1) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % roomKeys.length), 2200);
    return () => window.clearInterval(timer);
  }, [rotating]);

  const desktop = useDesktopMotion();
  useEffect(() => {
    if (editMode || reducedMotion || !desktop) return;
    const gallery = galleryRef.current;
    const band = bandRef.current;
    if (!gallery || !band) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = gallery.getBoundingClientRect();
      const distance = rect.top + rect.height / 2 - window.innerHeight / 2;
      band.style.transform = `translate3d(0,${(distance * -0.12).toFixed(1)}px,0)`;
    };
    const scroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", scroll);
      if (frame) cancelAnimationFrame(frame);
      band.style.transform = "";
    };
  }, [desktop, editMode, reducedMotion]);

  const nextAvailable = (from: number, delta: number) => {
    for (let offset = 1; offset <= roomKeys.length; offset += 1) {
      const candidate = (from + delta * offset + roomKeys.length * 2) % roomKeys.length;
      if (roomImage(candidate).src) return candidate;
    }
    return from;
  };
  const open = (roomIndex: number) => {
    if (!editMode && roomImage(roomIndex).src) setModalIndex(roomIndex);
  };
  const positionFor = (roomIndex: number) => {
    let position = roomIndex - index;
    if (position > roomKeys.length / 2) position -= roomKeys.length;
    if (position < -roomKeys.length / 2) position += roomKeys.length;
    return Math.max(-2, Math.min(2, position));
  };
  const swipe = (distance: number) => {
    if (Math.abs(distance) > 50) setIndex((current) => (current + (distance > 0 ? -1 : 1) + roomKeys.length) % roomKeys.length);
  };
  const resetStageDrag = (event: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    if (!stageDrag.current.active) return;
    const distance = stageDrag.current.distance;
    const moved = stageDrag.current.moved;
    if (stageDrag.current.frame) window.cancelAnimationFrame(stageDrag.current.frame);
    stageDrag.current = { active: false, startX: 0, distance: 0, moved: false, frame: 0 };
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (!commit || !moved) {
      stageRef.current?.style.removeProperty("--gallery-drag");
      setDragging(false);
      return;
    }
    suppressStageClick.current = true;
    swipe(distance);
    setDragging(false);
    window.requestAnimationFrame(() => stageRef.current?.style.removeProperty("--gallery-drag"));
    window.setTimeout(() => { suppressStageClick.current = false; }, 0);
  };
  const startStageDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (editMode || (event.pointerType === "mouse" && event.button !== 0)) return;
    stageDrag.current = { active: true, startX: event.clientX, distance: 0, moved: false, frame: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };
  const dragStage = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!stageDrag.current.active) return;
    const distance = event.clientX - stageDrag.current.startX;
    stageDrag.current.distance = distance;
    if (Math.abs(distance) > 5) stageDrag.current.moved = true;
    if (stageDrag.current.frame) return;
    stageDrag.current.frame = window.requestAnimationFrame(() => {
      stageDrag.current.frame = 0;
      stageRef.current?.style.setProperty(
        "--gallery-drag",
        `${Math.max(-140, Math.min(140, stageDrag.current.distance))}px`,
      );
    });
  };

  useEffect(() => {
    if (modalIndex === null) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModalIndex(null);
      else if (event.key === "ArrowLeft") setModalIndex((value) => value === null ? null : nextAvailable(value, -1));
      else if (event.key === "ArrowRight") setModalIndex((value) => value === null ? null : nextAvailable(value, 1));
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", keydown);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", keydown); };
  }, [modalIndex]);

  return (
    <div id="gallery">
    {/* PC (1024px+) uses the pinned scroll stage; the editor keeps this gallery on every width. */}
    {editMode ? null : <SpaceStage content={content} />}
    <section
      ref={galleryRef}
      className={`${styles.gallery} ${editMode ? "" : styles.belowDesktop}`}
      data-scroll-world-scene
      onMouseEnter={() => setRotationActive(true)}
      onMouseLeave={() => setRotationActive(false)}
      onFocusCapture={() => setRotationActive(true)}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setRotationActive(false); }}
    >
      <div ref={bandRef} className={styles.leftBand} />
      <ImageSlot className={styles.blurBackground} label="" alt="" editId="home.gallery.background" image={getImage(content, "home.gallery.background")} />
      <div className={styles.heading} data-scroll-world-layer="copy"><span {...textEditProps("home.gallery.eyebrow")}>{getText(content, "home.gallery.eyebrow")}</span><h2><EditableRichText id="home.gallery.title" value={getText(content, "home.gallery.title")} /></h2></div>

      <div
        ref={stageRef}
        className={`${styles.stage} ${dragging ? styles.stageDragging : ""}`}
        data-scroll-world-layer="depth"
        onPointerDown={startStageDrag}
        onPointerMove={dragStage}
        onPointerUp={(event) => resetStageDrag(event, true)}
        onPointerCancel={(event) => resetStageDrag(event, false)}
        onDragStart={(event) => event.preventDefault()}
        onClickCapture={(event) => {
          if (!suppressStageClick.current) return;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {roomKeys.map((room, roomIndex) => {
          const position = positionFor(roomIndex);
          const isCurrent = position === 0;
          return (
            <button
              type="button"
              className={styles.room}
              data-position={position}
              aria-label={isCurrent ? `${roomName(roomIndex)} 크게 보기` : `${roomName(roomIndex)} 보기`}
              aria-disabled={isCurrent && !roomImage(roomIndex).src}
              tabIndex={Math.abs(position) <= 1 ? 0 : -1}
              onClick={() => isCurrent ? open(roomIndex) : setIndex(roomIndex)}
              key={room}
            >
              <ImageSlot className={styles.photoSlot} label="" alt="" editId={`home.gallery.${room}`} image={roomImage(roomIndex)} />
              <b {...textEditProps(`home.gallery.room.${room}`)}>{roomName(roomIndex)}</b>
            </button>
          );
        })}
      </div>

      <div className={styles.controls}>
        <div className={styles.pages} role="tablist" aria-label="시설 공간 선택">{roomKeys.map((room, roomIndex) => <button type="button" role="tab" aria-selected={roomIndex === index} data-edit-control className={roomIndex === index ? styles.active : ""} aria-label={`${String(roomIndex + 1).padStart(2, "0")} · ${roomName(roomIndex)}`} onClick={() => setIndex(roomIndex)} key={room} />)}</div>
        {boardPreview ? <div className={styles.boardNavigator} data-edit-control aria-label="편집할 시설 사진 이동">
          <button type="button" onClick={() => setIndex((current) => (current - 1 + roomKeys.length) % roomKeys.length)} aria-label="이전 시설 사진">‹</button>
          <span>{String(index + 1).padStart(2, "0")} / {String(roomKeys.length).padStart(2, "0")}</span>
          <button type="button" onClick={() => setIndex((current) => (current + 1) % roomKeys.length)} aria-label="다음 시설 사진">›</button>
        </div> : null}
      </div>

      {modalIndex !== null && roomImage(modalIndex).src ? <div className={styles.modal} role="dialog" aria-modal="true" aria-label={`${roomName(modalIndex)} 크게 보기`} onMouseDown={(event) => { if (event.target === event.currentTarget) setModalIndex(null); }} onTouchStart={(event) => { modalTouchStart.current = event.changedTouches[0]?.clientX ?? null; }} onTouchEnd={(event) => { if (modalTouchStart.current === null) return; const distance = (event.changedTouches[0]?.clientX ?? modalTouchStart.current) - modalTouchStart.current; if (Math.abs(distance) > 50) setModalIndex(nextAvailable(modalIndex, distance > 0 ? -1 : 1)); modalTouchStart.current = null; }}>
        <button type="button" className={styles.modalClose} onClick={() => setModalIndex(null)}>{getText(content, "home.gallery.modalClose")} ×</button>
        <button type="button" className={`${styles.modalArrow} ${styles.modalPrevious}`} onClick={() => setModalIndex(nextAvailable(modalIndex, -1))} aria-label={getText(content, "home.gallery.modalPrevious")}>‹</button>
        <figure><div><Image src={roomImage(modalIndex).src!} alt={roomImage(modalIndex).alt} fill sizes="100vw" /></div><figcaption>{roomName(modalIndex)}</figcaption></figure>
        <button type="button" className={`${styles.modalArrow} ${styles.modalNext}`} onClick={() => setModalIndex(nextAvailable(modalIndex, 1))} aria-label={getText(content, "home.gallery.modalNext")}>›</button>
      </div> : null}
    </section>
    </div>
  );
}
