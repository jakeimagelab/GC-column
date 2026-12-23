"use client";

import { useEffect, useRef, useState, useTransition, type CSSProperties, type PointerEvent } from "react";
import { AdminButton, AdminInput, AdminLabel, SectionTitle, SegmentTabs } from "@/app/admin/ui";
import { savePopupLayout } from "@/app/admin/popupActions";
import { PopupSlides, PopupWindows } from "@/components/HomePopups";
import { alignPopupAxis, type PopupAlignmentAxis } from "@/lib/popupAlignment";
import { activePopups, defaultPopupPosition, MAX_DESKTOP_POPUPS, type PopupDevice, type PopupPlacement, type PopupPoint, type PopupRow } from "@/lib/popups";
import styles from "./popups.module.css";

const viewports = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const clamp = (number: number) => Math.max(0, Math.min(100, Math.round(number)));

export function PopupLayoutEditor({ rows, now, activePromotionSlugs }: { rows: PopupRow[]; now: number; activePromotionSlugs: string[] }) {
  const popups = activePopups(rows, now, new Set(activePromotionSlugs));
  const rowsById = new Map(rows.map((row) => [row.id, row]));
  const initial = popups.map((popup) => ({
    id: popup.id, version: rowsById.get(popup.id)!.updated_at, position: popup.position ?? {},
  }));
  const snapshot = JSON.stringify(initial);
  const [draft, setDraft] = useState<{ snapshot: string; entries: PopupPlacement[] }>();
  const entries = draft?.snapshot === snapshot ? draft.entries : initial;
  const dirty = JSON.stringify(entries) !== snapshot;
  const [device, setDevice] = useState<PopupDevice>("desktop");
  const [selectedId, setSelectedId] = useState<string>();
  const [orderTarget, setOrderTarget] = useState<number>();
  const [guides, setGuides] = useState<Partial<PopupPoint>>({});
  const [message, setMessage] = useState<{ ok: boolean; message: string }>();
  const [pending, startTransition] = useTransition();
  const frame = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState(0);
  const drag = useRef<{ id: string; pointer: PopupPoint; x: PopupAlignmentAxis; y: PopupAlignmentAxis; point: PopupPoint; frame: DOMRect }>(null);
  const orderDrag = useRef<{ id: string; x: number; y: number; target?: number }>(null);
  const viewport = viewports[device];
  const scale = frameWidth / viewport.width;
  const selected = entries.find((entry) => entry.id === selectedId) ?? entries[0];
  const selectedIndex = entries.indexOf(selected);
  const point = selected?.position.desktop ?? defaultPopupPosition.desktop;
  const canPosition = device === "desktop" && selectedIndex >= 0 && selectedIndex < MAX_DESKTOP_POPUPS;
  const previewPopups = entries.flatMap((entry) => {
    const popup = popups.find(({ id }) => id === entry.id);
    return popup ? [{ ...popup, position: entry.position }] : [];
  });

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setFrameWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  function update(next: PopupPlacement[]) {
    setDraft({ snapshot, entries: next });
    setMessage(undefined);
  }

  function reorder(id: string, index: number) {
    const current = entries.findIndex((entry) => entry.id === id);
    if (pending || current < 0 || current === index || index < 0 || index >= entries.length) return;
    const next = entries.slice();
    next.splice(index, 0, ...next.splice(current, 1));
    update(next);
    setSelectedId(id);
  }

  function move(id: string, next: PopupPoint) {
    if (pending) return;
    update(entries.map((entry) => entry.id === id ? {
      ...entry, position: { ...entry.position, desktop: { x: clamp(next.x), y: clamp(next.y) } },
    } : entry));
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (pending || event.button !== 0) return;
    const slot = event.currentTarget.closest("[data-popup-slot]")?.getBoundingClientRect();
    const card = event.currentTarget.closest("[data-popup-window]");
    const popup = card?.getBoundingClientRect();
    const bounds = card?.closest("[data-popup-canvas]")?.getBoundingClientRect();
    if (!slot || !card || !popup || !bounds) return;
    const peerStarts = Array.from(frame.current?.querySelectorAll("[data-popup-window]") ?? [])
      .filter((peer) => peer !== card).map((peer) => peer.getBoundingClientRect().top);
    setSelectedId(id);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id, pointer: { x: event.clientX, y: event.clientY }, frame: bounds,
      x: { origin: slot.left, cardSize: popup.width, travel: slot.width - popup.width },
      y: { origin: slot.top, cardSize: popup.height, travel: slot.height - popup.height, peerStarts },
      point: entries.find((entry) => entry.id === id)?.position.desktop ?? defaultPopupPosition.desktop,
    };
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (!active) return;
    const { id, pointer, point, frame: bounds } = active;
    const offset = (delta: number, travel: number) => travel > 0 ? delta * 100 / travel : 0;
    const x = alignPopupAxis(point.x + offset(event.clientX - pointer.x, active.x.travel), active.x);
    const y = alignPopupAxis(point.y + offset(event.clientY - pointer.y, active.y.travel), active.y);
    move(id, { x: x.position, y: y.position });
    setGuides({
      x: x.guide === undefined ? undefined : (x.guide - bounds.left) / scale,
      y: y.guide === undefined ? undefined : (y.guide - bounds.top) / scale,
    });
  }

  function trackOrder(event: PointerEvent<HTMLButtonElement>) {
    const active = orderDrag.current;
    if (!active || Math.hypot(event.clientX - active.x, event.clientY - active.y) < 5) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-popup-order-index]")?.dataset.popupOrderIndex;
    active.target = target === undefined ? undefined : Number(target);
    setOrderTarget(active.target);
  }

  function save() {
    startTransition(async () => {
      try {
        const result = await savePopupLayout(entries);
        setMessage(result);
        if (result.ok) setDraft(undefined);
      } catch {
        setMessage({ ok: false, message: "배치를 저장하지 못했습니다. 다시 시도해 주세요." });
      }
    });
  }

  return <section className={styles.layoutEditor} aria-labelledby="popup-layout-title">
    <div className={styles.layoutHeader}>
      <SectionTitle id="popup-layout-title">홈 화면 팝업 배치</SectionTitle>
      <SegmentTabs plain role="group" aria-label="미리보기 화면 선택">
        <button type="button" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>PC</button>
        <button type="button" aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>모바일</button>
      </SegmentTabs>
    </div>
    {entries.length ? <ol className={styles.layoutOrder} aria-label="팝업 표시 순서">
      {entries.map((entry, index) => (
        <li key={entry.id} data-popup-order-index={index} data-drop-target={orderTarget === index || undefined}>
          <button type="button" aria-pressed={entry.id === selected?.id} title={rowsById.get(entry.id)?.title}
            onClick={() => setSelectedId(entry.id)}
            onPointerDown={(event) => {
              if (pending || event.button !== 0) return;
              orderDrag.current = { id: entry.id, x: event.clientX, y: event.clientY };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={trackOrder}
            onPointerUp={() => {
              const active = orderDrag.current;
              if (active?.target !== undefined) reorder(active.id, active.target);
            }}
            onLostPointerCapture={() => {
              orderDrag.current = null;
              setOrderTarget(undefined);
            }}>
            <span aria-hidden="true">⋮⋮</span>
            <span className={styles.orderLabel}>{index + 1}. {rowsById.get(entry.id)?.title}</span>
            {device === "desktop" && index >= MAX_DESKTOP_POPUPS ? <small>모바일</small> : null}
          </button>
        </li>
      ))}
    </ol> : null}
    <div className={styles.previewScreen} ref={frame} data-device={device} data-empty={entries.length ? undefined : ""}
      style={{ "--preview-ratio": viewport.width / viewport.height } as CSSProperties}>
      {scale > 0 ? <div className={styles.previewCanvas} data-popup-canvas style={{ ...viewport, transform: `scale(${scale})` }}>
        <iframe src="/" title="실제 홈 화면" data-popup-preview tabIndex={-1} />
        {entries.length ? <>
          <div className={styles.previewShade} />
          {device === "mobile" ? (
            <PopupSlides popups={previewPopups} selectedId={selected?.id} onSelect={setSelectedId} />
          ) : <>
            <PopupWindows popups={previewPopups} editHandle={(popup) => (
              <button type="button" className={styles.moveHandle} aria-label={`${rowsById.get(popup.id)?.title} 위치 이동`}
                aria-pressed={selected?.id === popup.id} onPointerDown={(event) => startDrag(event, popup.id)}
                onPointerMove={moveDrag} onLostPointerCapture={() => {
                  drag.current = null;
                  setGuides({});
                }}
                onClick={() => setSelectedId(popup.id)}>이동</button>
            )} />
            {guides.x !== undefined ? <span aria-hidden="true" className={styles.verticalGuide} style={{ left: guides.x }} /> : null}
            {guides.y !== undefined ? <span aria-hidden="true" className={styles.horizontalGuide} style={{ top: guides.y }} /> : null}
          </>}
        </> : null}
      </div> : null}
      {entries.length ? null : <p className={styles.previewEmpty}>현재 노출 중인 팝업이 없습니다</p>}
    </div>
    <p className={styles.layoutHint}>{device === "desktop"
      ? "순서를 끌어 바꾸고, 창을 옮길 때 정렬선을 활용하세요."
      : "순서대로 한 장씩 표시됩니다. 카드를 끌어 순서를 바꾸세요."}</p>
    {selected ? <>
      <div className={styles.positionControls}>
        <div className={styles.positionTitle}>
          <strong>{rowsById.get(selected.id)?.title}</strong>
          <AdminButton disabled={pending || selectedIndex === 0} onClick={() => reorder(selected.id, selectedIndex - 1)}>
            {device === "desktop" ? "왼쪽으로" : "이전 순서"}
          </AdminButton>
          <AdminButton disabled={pending || selectedIndex === entries.length - 1} onClick={() => reorder(selected.id, selectedIndex + 1)}>
            {device === "desktop" ? "오른쪽으로" : "다음 순서"}
          </AdminButton>
        </div>
        {canPosition ? <>
          <AdminLabel>가로 위치 (%)
            <AdminInput type="number" min={0} max={100} value={point.x} disabled={pending}
              onChange={(event) => move(selected.id, { ...point, x: Number(event.target.value) })} />
          </AdminLabel>
          <AdminLabel>세로 위치 (%)
            <AdminInput type="number" min={0} max={100} value={point.y} disabled={pending}
              onChange={(event) => move(selected.id, { ...point, y: Number(event.target.value) })} />
          </AdminLabel>
          <AdminButton disabled={pending} onClick={() => move(selected.id, defaultPopupPosition.desktop)}>기본 위치</AdminButton>
        </> : null}
      </div>
      <div className={styles.saveRow}>
        <AdminButton disabled={pending || !dirty} onClick={() => update(initial)}>변경 취소</AdminButton>
        <AdminButton variant="primary" disabled={pending || !dirty} onClick={save}>{pending ? "저장 중…" : "배치 저장"}</AdminButton>
        {message ? <p role="status" className={message.ok ? styles.success : styles.error}>{message.message}</p> : null}
      </div>
    </> : null}
  </section>;
}
