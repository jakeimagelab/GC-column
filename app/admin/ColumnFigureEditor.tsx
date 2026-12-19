"use client";

import Image from "next/image";
import { useRef, useState, type PointerEvent } from "react";
import type { ColumnFigureImage, ColumnFigurePin } from "@/content/types";
import { figureSizes, figureWidths } from "@/lib/columnWebzine";
import styles from "./columnEditor.module.css";

export function ColumnFigureEditor({ figure, number, fieldPath, onChange, onMove, onDelete, canMoveUp = true, canMoveDown = true }: {
  figure: ColumnFigureImage; number: number; fieldPath: string;
  onChange: (figure: ColumnFigureImage) => void;
  onMove: (direction: -1 | 1) => void;
  onDelete: () => void;
  canMoveUp?: boolean; canMoveDown?: boolean;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const pins = figure.pins ?? [];
  const size = figure.size ?? "body";
  const width = figure.width ?? natural?.width;
  const height = figure.height ?? natural?.height;
  const update = (patch: Partial<ColumnFigureImage>) => onChange({ ...figure, width, height, ...patch });
  const position = (event: PointerEvent<HTMLElement>) => {
    const rect = surface.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const percent = (value: number) => Math.round(Math.min(100, Math.max(0, value * 100)) * 100) / 100;
    return { x: percent((event.clientX - rect.left) / rect.width), y: percent((event.clientY - rect.top) / rect.height) };
  };
  function updatePin(index: number, patch: Partial<ColumnFigurePin>) {
    update({ pins: pins.map((pin, i) => i === index ? { ...pin, ...patch } : pin) });
  }
  return <div className={styles.figureEditor} id={`column-field-${fieldPath}`}>
    <div className={styles.figureToolbar}>
      {figureSizes.map(([value, label]) => <button key={value} type="button" aria-pressed={size === value} onClick={() => update({ size: value })}>{label}</button>)}
      <button type="button" disabled={pins.length >= 20} aria-pressed={adding} onClick={() => setAdding(!adding)}>+ 번호 핀</button>
      <span className={styles.figureMoveButtons}>
        <button type="button" aria-label="그림 위로 이동" disabled={!canMoveUp} onClick={() => onMove(-1)}>↑</button>
        <button type="button" aria-label="그림 아래로 이동" disabled={!canMoveDown} onClick={() => onMove(1)}>↓</button>
        <button type="button" onClick={onDelete}>삭제</button>
      </span>
    </div>
    {width && width < figureWidths[size] ? <p className={styles.figureWarning}>원본이 작습니다({width}px). &apos;작게&apos; 권장</p> : null}
    <div className={styles.figurePinSurface} data-size={size} ref={surface} data-adding={adding} onPointerDown={(event) => {
      if (!adding || event.target instanceof HTMLButtonElement) return;
      const point = position(event);
      if (!point) return;
      update({ pins: [...pins, { ...point, label: "" }] });
      setSelected(pins.length);
      setAdding(false);
    }}>
      <Image src={figure.src} alt={figure.alt || figure.caption} width={width || 1200} height={height || 900} unoptimized draggable={false}
        onLoad={(event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
      {pins.map((pin, index) => <button type="button" key={index} className={styles.editPin} aria-label={`번호 핀 ${index + 1}`} aria-pressed={selected === index}
        style={{ left: `${pin.x}%`, top: `${pin.y}%` }} onPointerDown={(event) => {
          event.stopPropagation(); setSelected(index); drag.current = index; event.currentTarget.setPointerCapture(event.pointerId);
        }} onPointerMove={(event) => { if (drag.current !== index) return; const point = position(event); if (point) updatePin(index, point); }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onClick={() => setSelected(index)}>{index + 1}</button>)}
    </div>
    {pins.length ? <div className={styles.pinLabels}>{pins.map((pin, index) => <label key={index}><b>{index + 1}</b><input placeholder="라벨 이름 입력" value={pin.label} maxLength={300} onChange={(event) => updatePin(index, { label: event.target.value })} /></label>)}
      {selected !== null ? <button type="button" onClick={() => { update({ pins: pins.filter((_, index) => index !== selected) }); setSelected(null); }}>선택한 핀 삭제</button> : null}</div> : null}
    <div className={styles.figureFields}>
      <label htmlFor={`column-field-${fieldPath}.caption`}>그림 {number}.</label><input id={`column-field-${fieldPath}.caption`} value={figure.caption} placeholder="캡션 입력" maxLength={1000} onChange={(event) => { const caption = event.target.value; update({ caption, alt: !figure.alt || figure.alt === figure.caption ? caption : figure.alt }); }} />
      <label htmlFor={`column-field-${fieldPath}.alt`}>대체텍스트</label><input id={`column-field-${fieldPath}.alt`} value={figure.alt} maxLength={500} placeholder="대체텍스트 입력" onChange={(event) => update({ alt: event.target.value })} />
      <label htmlFor={`column-field-${fieldPath}.source`}>출처</label><input id={`column-field-${fieldPath}.source`} value={figure.source ?? ""} maxLength={1000} placeholder="출처를 입력하세요" data-warning={!figure.source?.trim()} onChange={(event) => update({ source: event.target.value })} />
    </div>
    {figure.aiGenerated ? <p className={styles.figureAiLabel}>AI 생성 이미지 · 발행 시 캡션에 표시됩니다.</p> : null}
  </div>;
}
