"use client";

// 자르기: the whole original picture with the part to keep in the light. The
// part is dragged by its inside, edges and corners, or moved with the arrow
// keys. Applying asks the server for a new file (cropColumnImage).

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { ColumnFigureImage } from "@/content/types";
import { figureWidths, sizedColumnFigure } from "@/lib/columnWebzine";
import { MIN_CROP_SIDE, cropRatios, croppedSize, fitRatio, fullBox, isFullBox, minCropSide, moveBox, movePins, ratioOf, resizeBox, roundBox, type CropBox, type CropHandle, type CropRatio, type PictureSize } from "@/lib/columnCrop";
import { cropColumnImage } from "./columnActions";
import { AdminDialog, dialogButton, useConfirm } from "./ui/AdminDialog";
import styles from "./columnCrop.module.css";

const handles: CropHandle[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }];
const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** The smallest the box gets on screen, so its handles can still be held. */
const SMALLEST_ON_SCREEN = 56;

export function ColumnCropDialog({ id, figure, onApply, onClose }: {
  id: string;
  figure: ColumnFigureImage;
  /** Returns a message when the picture could not be changed. */
  onApply: (figure: ColumnFigureImage) => string | undefined;
  onClose: () => void;
}) {
  const source = figure.original?.src ?? figure.src;
  const [picture, setPicture] = useState<PictureSize | null>(null);
  const [ratio, setRatio] = useState<CropRatio>(figure.crop?.ratio ?? "free");
  const [box, setBox] = useState<CropBox | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, confirmElement] = useConfirm();
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{ pointer: number; x: number; y: number; box: CropBox; handle: CropHandle | null; scale: number } | null>(null);
  const working = useRef(false);

  const loaded = (element: HTMLImageElement) => {
    if (picture || !element.naturalWidth) return;
    const size = { width: element.naturalWidth, height: element.naturalHeight };
    setPicture(size);
    setBox(figure.crop ? roundBox(figure.crop, size) : fullBox(size));
  };
  // The picture may be ready before React listens for its load event.
  useEffect(() => { if (image.current?.complete) loaded(image.current); });

  const chooseRatio = (value: CropRatio) => {
    setRatio(value);
    const wanted = ratioOf(value);
    if (picture && wanted) setBox(roundBox(fitRatio(picture, wanted), picture));
  };
  const start = (event: PointerEvent<HTMLElement>, handle: CropHandle | null) => {
    if (busy || drag.current || !box || !picture || !image.current || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, box, handle, scale: picture.width / image.current.getBoundingClientRect().width };
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const from = drag.current;
    if (!from || from.pointer !== event.pointerId || !picture) return;
    const dx = (event.clientX - from.x) * from.scale, dy = (event.clientY - from.y) * from.scale;
    setBox(roundBox(from.handle
      ? resizeBox(from.box, from.handle, dx, dy, picture, ratioOf(ratio), minCropSide(picture, SMALLEST_ON_SCREEN * from.scale))
      : moveBox(from.box, dx, dy, picture), picture));
  };
  const end = (event: PointerEvent<HTMLElement>) => { if (drag.current?.pointer === event.pointerId) drag.current = null; };
  const dragging = (handle: CropHandle | null) => ({ onPointerDown: (event: PointerEvent<HTMLElement>) => start(event, handle), onPointerMove: move, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end });
  const nudge = (event: KeyboardEvent) => {
    const arrow = arrows[event.key];
    if (!arrow || busy || !box || !picture) return;
    event.preventDefault();
    const step = Math.max(1, Math.round(Math.max(picture.width, picture.height) * (event.shiftKey ? 0.05 : 0.01)));
    setBox(roundBox(moveBox(box, arrow[0] * step, arrow[1] * step, picture), picture));
  };

  // The figure showing `to` of the original: pins follow, the rest stays.
  const change = async (to: CropBox, size: PictureSize) => {
    const from = figure.crop ?? fullBox(size);
    const { pins, lost } = movePins(figure.pins ?? [], from, to);
    if (lost && !await confirm({ title: `핀 ${lost}개가 잘려 나갑니다. 계속할까요?`, confirmLabel: "계속", tone: "primary" })) return null;
    const { original, crop, ...rest } = figure;
    void original; void crop;
    return { ...rest, size: sizedColumnFigure(figure).size, ...(figure.pins ? { pins } : {}) };
  };
  const finish = (next: ColumnFigureImage) => { const problem = onApply(next); if (problem) setError(problem); else onClose(); };
  const restore = async () => {
    const original = figure.original;
    if (!original || working.current) return;
    const next = await change(fullBox(original), original);
    if (next) finish({ ...next, ...original });
  };
  const apply = async () => {
    if (!box || !picture || working.current) return;
    if (isFullBox(box, picture)) { if (figure.original) await restore(); else onClose(); return; }
    const kept = figure.crop;
    if (kept && kept.ratio === ratio && kept.x === box.x && kept.y === box.y && kept.width === box.width && kept.height === box.height) { onClose(); return; }
    working.current = true;
    try {
      const next = await change(box, picture);
      if (!next) return;
      setBusy(true); setError("");
      const result = await cropColumnImage(id, source, { ...box, ratio });
      if (!result.src) { setError(result.message ?? "사진을 자르지 못했습니다."); return; }
      finish({ ...next, src: result.src, width: result.width, height: result.height, original: result.original, crop: result.crop });
    } catch { setError("사진을 자르지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요."); }
    finally { working.current = false; setBusy(false); }
  };

  const size = box ? croppedSize(box) : null;
  const shown = figure.size ?? sizedColumnFigure(figure).size ?? "body";
  const place: CSSProperties | undefined = box && picture ? { left: `${box.x / picture.width * 100}%`, top: `${box.y / picture.height * 100}%`, width: `${box.width / picture.width * 100}%`, height: `${box.height / picture.height * 100}%` } : undefined;
  return <><AdminDialog title="사진 자르기" size="wide" className={styles.dialog} backdropClose={false} onClose={() => { if (!busy) onClose(); }} actions={<>
    {figure.original ? <button type="button" className={`${dialogButton("txt")} ${styles.restore}`} disabled={busy} onClick={() => void restore()}>원본으로 되돌리기</button> : null}
    <button type="button" className={dialogButton("line")} disabled={busy} onClick={onClose}>취소</button>
    <button type="button" className={dialogButton("pri")} disabled={busy || !box} onClick={() => void apply()}>{busy ? "적용 중…" : "적용"}</button>
  </>}>
    <div onKeyDown={nudge}>
      <div className={styles.ratios} role="group" aria-label="비율">
        {cropRatios.map((item) => <button key={item.value} type="button" aria-pressed={ratio === item.value} disabled={busy || !picture} onClick={() => chooseRatio(item.value)}>{item.label}</button>)}
      </div>
      <div className={styles.stage} data-busy={busy ? "" : undefined}>
        <div className={styles.picture} style={picture ? { "--shape": picture.width / picture.height } as CSSProperties : undefined} data-ready={picture ? "" : undefined}>
          {/* The uncropped file as it is: positions are its own pixels. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={image} src={source} alt="자르기 전 사진 전체" draggable={false} onLoad={(event) => loaded(event.currentTarget)} onError={() => setError("원본 사진을 불러오지 못했습니다.")} />
          {place ? <>
            <div className={styles.shade} aria-hidden="true"><i style={place} /></div>
            <div className={styles.box} style={place} tabIndex={0} role="group" aria-label="남길 부분. 화살표 키로 옮깁니다." {...dragging(null)}>
              {handles.map((handle) => <span key={`${handle.x}${handle.y}`} className={styles.handle} data-x={handle.x} data-y={handle.y} aria-hidden="true" {...dragging(handle)} />)}
            </div>
          </> : null}
        </div>
      </div>
      <p className={styles.size} aria-live="polite">{size ? `자른 뒤 크기 ${size.width} x ${size.height}` : error ? "" : "사진을 불러오는 중…"}</p>
      {size && size.width < figureWidths[shown] ? <p className={styles.warning}>원본이 작습니다({size.width}px). &apos;작게&apos; 권장</p> : null}
      {picture && Math.min(picture.width, picture.height) <= MIN_CROP_SIDE ? <p className={styles.warning}>사진이 너무 작아 더 자를 수 없습니다.</p> : null}
      {error ? <p className={styles.warning} role="alert">{error}</p> : null}
    </div>
  </AdminDialog>{confirmElement}</>;
}
