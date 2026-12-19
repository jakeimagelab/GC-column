"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { ColumnImageSection } from "@/content/types";
import { AdminButton, AdminInput, AdminLabel, Chip } from "./ui";
import styles from "./columnEditor.module.css";

import { figureSizes, figureWidths } from "@/lib/columnWebzine";
type ImageDetails = Pick<ColumnImageSection, "alt" | "caption" | "ratio" | "size" | "source">;

export function ColumnImageDialog({ file, onClose, onInsert }: {
  file: File;
  onClose: () => void;
  onInsert: (details: ImageDetails) => Promise<string | undefined>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState("");
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [figureSize, setFigureSize] = useState<NonNullable<ColumnImageSection["size"]>>("body");
  const [source, setSource] = useState("");
  const [originalWidth, setOriginalWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => { if (node?.open) node.close(); };
  }, []);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    let active = true;
    image.onload = () => { if (active) { setPreview(url); setOriginalWidth(image.naturalWidth); } };
    image.onerror = () => { if (active) setError("미리보기를 열 수 없습니다. 파일 형식을 확인해 주세요."); };
    image.src = url;
    return () => { active = false; URL.revokeObjectURL(url); };
  }, [file]);

  async function insert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !preview || !alt.trim() || !caption.trim()) return;
    setBusy(true);
    setError("");
    try {
      const message = await onInsert({ alt: alt.trim(), caption: caption.trim(), ratio: "original", size: figureSize, source: source.trim() });
      if (message) setError(message);
      else onClose();
    } finally {
      setBusy(false);
    }
  }

  const button = busy ? "올리는 중…" : !alt.trim() ? "대체텍스트를 입력하세요" : !caption.trim() ? "캡션을 입력하세요" : "넣기";
  const size = file.size >= 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)}MB` : `${Math.max(1, Math.round(file.size / 1024))}KB`;

  return <dialog className={styles.imageDialog} ref={dialog} aria-labelledby="column-image-title"
    onClose={(event) => { if (!event.currentTarget.open) onClose(); }} onCancel={(event) => { if (busy) event.preventDefault(); }}>
    <form onSubmit={insert}>
      <header>
        <h2 id="column-image-title">이미지 넣기</h2>
        <AdminButton variant="ghost" aria-label="이미지 넣기 닫기" disabled={busy} onClick={onClose}>✕</AdminButton>
      </header>
      <div className={styles.imageDialogBody}>
        <div className={styles.imageSelection}>
          <div className={styles.imagePreview} >
            {/* This preview reads a temporary blob URL created from the selected file. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {preview ? <img src={preview} alt="올린 이미지 미리보기" data-original /> : <span>올린 이미지 미리보기</span>}
          </div>
          <div className={styles.fileInfo}>
            <span>{file.name} · {size}</span>
            <span>가로 2400px로 줄여 저장합니다.</span>
            <fieldset><legend className="srOnly">이미지 크기</legend>
              <div className={styles.imageRatios}>{figureSizes.map(([value, label]) =>
                <Chip key={value} type="radio" name="image-size" value={value} checked={figureSize === value}
                  disabled={busy} onChange={() => setFigureSize(value)}>{label}</Chip>)}</div>
            </fieldset>
          </div>
        </div>
        {originalWidth > 0 && originalWidth < figureWidths[figureSize] ? <p className={styles.figureWarning}>원본이 작습니다({originalWidth}px). &apos;작게&apos; 권장</p> : null}
        <AdminLabel>
          <span>대체텍스트 <i aria-hidden="true">*</i> <small>이미지를 못 보는 사람·AI가 읽는 설명</small></span>
          <AdminInput required maxLength={500} value={alt} disabled={busy} onChange={(event) => setAlt(event.target.value)}
            placeholder="예: 장비의 위치와 피부층 표시" />
        </AdminLabel>
        <AdminLabel>
          <span>캡션 <i aria-hidden="true">*</i> <small>이미지 아래 보이는 한 줄</small></span>
          <AdminInput required maxLength={1000} value={caption} disabled={busy} onChange={(event) => { const value = event.target.value; if (!alt || alt === caption) setAlt(value); setCaption(value); }}
            placeholder="예: 에너지가 닿는 깊이 비교" />
        </AdminLabel>
        <AdminLabel>출처<AdminInput value={source} disabled={busy} maxLength={1000} placeholder="출처 입력" onChange={(event) => setSource(event.target.value)} /></AdminLabel>
        <p className={styles.imageNotice}>시술 전후 사진은 의료광고 규정상 올리지 않습니다. 원리 그림·장비·공간 사진을 써 주세요.</p>
        {error ? <p className={styles.imageError} role="alert">{error}</p> : null}
      </div>
      <footer>
        <AdminButton disabled={busy} onClick={onClose}>취소</AdminButton>
        <AdminButton type="submit" variant="primary" disabled={busy || !preview || !alt.trim() || !caption.trim()}>{button}</AdminButton>
      </footer>
    </form>
  </dialog>;
}
