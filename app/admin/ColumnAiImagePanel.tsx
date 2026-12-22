"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AiImageCandidate } from "@/lib/aiColumnImages";
import { generateAiColumnImages, writeColumnImagePrompt } from "./columnAiActions";
import styles from "./columnEditor.module.css";

export function ColumnAiImagePanel({ id, available, imageAvailable, selectedText = "", context = "", referenceMode = false, onClose, onInsert }: {
  id: string; available: boolean; imageAvailable: boolean; selectedText?: string; context?: string; referenceMode?: boolean; onClose: () => void; onInsert: (image: AiImageCandidate) => Promise<string | undefined>;
}) {
  const [description, setDescription] = useState("");
  const [style, setStyle] = useState("photo");
  const [ratio, setRatio] = useState("16:9");
  const [reference, setReference] = useState<File | null>(null);
  const [referencePreview, setReferencePreview] = useState("");
  const [external, setExternal] = useState(false);
  const [referenceSource, setReferenceSource] = useState("");
  const [similar, setSimilar] = useState(false);
  const [images, setImages] = useState<AiImageCandidate[]>([]);
  const [selected, setSelected] = useState(0);
  const [revision, setRevision] = useState("");
  const [revisionSource, setRevisionSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [writing, setWriting] = useState(false);
  const writePrompt = useCallback(async (file?: File) => {
    if (!available || (!selectedText.trim() && !file)) return;
    setWriting(true); setMessage("");
    try {
      const form = new FormData(); form.set("selected", selectedText); form.set("context", context); form.set("style", style); form.set("ratio", ratio);
      if (file) form.set("reference", file);
      const result = await writeColumnImagePrompt(id, form);
      if (result.prompt) setDescription(result.prompt); else setMessage(result.message ?? "프롬프트를 생성하지 못했습니다.");
    } catch { setMessage("프롬프트를 생성하지 못했습니다."); } finally { setWriting(false); }
  }, [available, id, selectedText, context, ratio, style]);
  const lastPromptSelection = useRef("");
  useEffect(() => {
    const selection = JSON.stringify([id, selectedText, context]);
    if (selectedText && !referenceMode && lastPromptSelection.current !== selection) {
      lastPromptSelection.current = selection;
      void writePrompt();
    }
  }, [id, selectedText, context, referenceMode, writePrompt]);
  useEffect(() => () => { if (referencePreview) URL.revokeObjectURL(referencePreview); }, [referencePreview]);
  const canGenerate = imageAvailable && description.trim() && (!external || !reference || referenceSource.trim()) && !busy && !writing;
  async function generate(edit = false) {
    if (!canGenerate || (edit && (!images[selected] || !revision.trim()))) return;
    setBusy(true); setMessage("");
    try {
      const form = new FormData();
      form.set("description", edit ? `${description}\n추가 수정 지시: ${revision}` : description);
      form.set("style", style);
      form.set("ratio", ratio);
      const file = edit ? new File([await (await fetch(images[selected].dataUrl)).blob()], "selected.webp", { type: "image/webp" }) : reference;
      const fromExternal = edit ? Boolean(revisionSource) : external;
      form.set("external", String(fromExternal));
      form.set("referenceSource", edit ? revisionSource : referenceSource);
      form.set("similar", String(edit ? !fromExternal : similar && !external));
      if (file) form.set("reference", file);
      const result = await generateAiColumnImages(id, form);
      if (!result.images) { setMessage(result.message ?? "이미지를 만들지 못했습니다."); return; }
      setRevisionSource(fromExternal ? (edit ? revisionSource : referenceSource) : "");
      setImages(result.images); setSelected(0); setRevision("");
    } catch { setMessage("이미지를 만들지 못했습니다."); } finally { setBusy(false); }
  }
  async function insert() {
    if (busy || !images[selected]) return;
    setBusy(true); setMessage("");
    try { const error = await onInsert(images[selected]); if (error) setMessage(error); else onClose(); }
    finally { setBusy(false); }
  }
  return <section className={styles.aiImagePanel} aria-label="AI 이미지 패널">
    <header><h3>{referenceMode ? "참고 이미지 다듬기" : "AI 이미지 만들기"}</h3><button type="button" disabled={busy} onClick={onClose} aria-label="AI 이미지 패널 닫기">×</button></header>
    {selectedText ? <blockquote>{selectedText}</blockquote> : null}
    {!available ? <p className={styles.aiKeyNotice}>텍스트 AI · API 키 연결 후 사용 가능</p> : null}
    {!imageAvailable ? <p className={styles.aiKeyNotice}>OpenAI 이미지 · API 키 연결 후 사용 가능</p> : null}
    <fieldset disabled={busy || writing}>
      <label>참고 이미지 <small>선택 · 본문에 저장하지 않음</small><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
        const file = event.target.files?.[0] ?? null;
        setReference(file);
        setReferencePreview(file ? URL.createObjectURL(file) : "");
        if (file) void writePrompt(file);
      }} /></label>
      {/* Temporary object URL, revoked when the file changes or the panel closes. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {referencePreview ? <img className={styles.aiReferencePreview} src={referencePreview} alt="참고 이미지 미리보기" /> : null}
      {reference ? <><label>참고 이미지 출처<select value={external ? "external" : "own"} onChange={(event) => { setExternal(event.target.value === "external"); setSimilar(false); }}><option value="own">직접 보유한 자료</option><option value="external">외부 자료</option></select></label>{external ? <label>자료 이름<input value={referenceSource} onChange={(event) => setReferenceSource(event.target.value)} maxLength={300} placeholder="자료 이름 입력" /></label> : null}
        <div className={styles.aiStyleChips}><button type="button" aria-pressed={!similar} onClick={() => setSimilar(false)}>구도·내용만 참고</button><button type="button" aria-pressed={similar} disabled={external} onClick={() => setSimilar(true)}>최대한 비슷하게</button></div></> : null}
      <label>AI 이미지 프롬프트<textarea rows={6} value={description} maxLength={3000} onChange={(event) => setDescription(event.target.value)} placeholder={writing ? "프롬프트 작성 중…" : "만들 이미지의 구도와 내용을 입력하세요."} /></label>
      <button type="button" disabled={!available || (!selectedText && !reference)} onClick={() => void writePrompt(reference ?? undefined)}>프롬프트 다시 작성</button>
      <div className={styles.aiStyleChips}>{["16:9", "4:3", "1:1", "9:16"].map(value => <button type="button" key={value} aria-pressed={ratio === value} onClick={() => setRatio(value)}>{value}</button>)}</div>
      <div className={styles.aiStyleChips}>{[["photo", "웹진 사진풍"], ["illustration", "부드러운 일러스트"], ["diagram", "단순 도해"]].map(([value, label]) => <button type="button" key={value} aria-pressed={style === value} onClick={() => setStyle(value)}>{label}</button>)}</div>
      <div className={styles.aiTone}><span><i/><i/><i/><i/></span> 글로리 톤 자동 적용 · 베이지·브라운, 부드러운 빛, 여백, 글자 없음</div>
      <p className={styles.aiKeyNotice}>실제 환자처럼 보이는 얼굴, 시술 전후 비교, 효과 보장 표현, 장비 이미지 생성 금지. 장비는 정품 사진을 사용합니다.</p>
      <button type="button" className={styles.aiPrimary} disabled={!canGenerate} onClick={() => void generate()}>{busy ? "생성 중…" : images.length ? "다시 만들기" : "이미지 4장 만들기"}</button>
      {images.length ? <><div className={styles.aiResults}>{images.map((image, index) => <button key={index} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>
        {/* Preview is a temporary generated data URL, not an uploaded asset. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image.dataUrl} alt={`AI 생성 후보 ${index + 1}`} />
      </button>)}</div><label>조금 수정<textarea rows={2} value={revision} maxLength={1000} onChange={(event) => setRevision(event.target.value)} /></label>
      <div className={styles.aiStyleChips}><button type="button" disabled={!canGenerate || !revision.trim()} onClick={() => void generate(true)}>조금 수정</button><button type="button" className={styles.aiPrimary} onClick={() => void insert()}>본문에 넣기</button></div></> : null}
    </fieldset>{message ? <p role="alert">{message}</p> : null}
  </section>;
}
