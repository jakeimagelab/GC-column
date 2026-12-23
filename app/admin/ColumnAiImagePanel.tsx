"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AiImageCandidate } from "@/lib/aiColumnImages";
import { generateAiColumnImages, writeColumnImagePrompt } from "./columnAiActions";
import { AdminDialog, dialogButton } from "./ui/AdminDialog";
import styles from "./columnEditorV2.module.css";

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
  const chips = (items: string[][], value: string, change: (value: string) => void) => <div className={styles.aiChips}>
    {items.map(([key, label]) => <button type="button" key={key} aria-pressed={value === key} onClick={() => change(key)}>{label}</button>)}
  </div>;
  const pickReference = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) return;
    setReference(file);
    setReferencePreview(file ? URL.createObjectURL(file) : "");
    void writePrompt(file);
  };
  return <AdminDialog title={referenceMode ? "참고 이미지 다듬기" : "이미지 만들기"} size="xl" closeButton className={styles.aiDialog} onClose={() => { if (!busy) onClose(); }} actions={<>
    <small className={styles.aiFootnote}>캡션에 &quot;AI 생성 이미지&quot;가 자동으로 표시됩니다.</small>
    {images.length ? <>
      <button type="button" className={dialogButton("line")} disabled={!canGenerate} onClick={() => void generate()}>{busy ? "만드는 중…" : "다시 만들기"}</button>
      <button type="button" className={dialogButton("pri")} disabled={busy} onClick={() => void insert()}>본문에 넣기</button>
    </> : <button type="button" className={dialogButton("pri")} disabled={!canGenerate} onClick={() => void generate()}>{busy ? "만드는 중…" : "이미지 4장 만들기"}</button>}
  </>}>
    <div className={styles.aiGrid}>
      <fieldset className={styles.aiForm} disabled={busy || writing}>
        {!available ? <p className={styles.aiNotice}>텍스트 AI · API 키 연결 후 사용 가능</p> : null}
        {!imageAvailable ? <p className={styles.aiNotice}>OpenAI 이미지 · API 키 연결 후 사용 가능</p> : null}
        {referenceMode ? <>
          <div className={styles.aiLabel}><b>참고 이미지</b>{reference ? <label className={styles.aiLink}>바꾸기<input type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={pickReference} /></label> : null}</div>
          {/* Temporary object URL, revoked when the file changes or the panel closes. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {referencePreview ? <img className={styles.aiReference} src={referencePreview} alt="참고 이미지 미리보기" />
            : <label className={styles.aiUpload}>참고 이미지 올리기<input type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={pickReference} /></label>}
          <small className={styles.aiHint}>참고만 하고 본문에는 올라가지 않습니다.</small>
          {reference ? <div className={styles.aiSource}>
            <select aria-label="참고 이미지 출처" value={external ? "external" : "own"} onChange={(event) => { setExternal(event.target.value === "external"); setSimilar(false); }}><option value="own">직접 보유한 자료</option><option value="external">외부 자료</option></select>
            {external ? <input aria-label="자료 이름" value={referenceSource} onChange={(event) => setReferenceSource(event.target.value)} maxLength={300} placeholder="자료 이름 입력" /> : null}
          </div> : null}
        </> : selectedText ? <>
          <div className={styles.aiLabel}><b>선택한 글</b></div>
          <blockquote className={styles.aiQuote}>{selectedText}</blockquote>
        </> : null}
        <div className={styles.aiLabel}><b>{referenceMode ? "AI가 읽은 내용" : "그릴 내용"}</b><small>직접 고칠 수 있어요</small></div>
        <textarea className={styles.aiText} rows={referenceMode ? 3 : 6} value={description} maxLength={3000} onChange={(event) => setDescription(event.target.value)} placeholder={writing ? "그릴 내용을 쓰는 중…" : referenceMode ? "참고 이미지를 올리면 AI가 읽은 내용이 여기에 나옵니다." : "만들 이미지의 구도와 내용을 입력하세요."} />
        {referenceMode ? <><div className={styles.aiLabel}><b>참고 정도</b></div>
          <div className={styles.aiChips}><button type="button" aria-pressed={!similar} onClick={() => setSimilar(false)}>구도·내용만 참고</button><button type="button" aria-pressed={similar} disabled={external} onClick={() => setSimilar(true)}>최대한 비슷하게</button></div></> : null}
        <div className={styles.aiLabel}><b>스타일</b></div>
        {chips([["photo", "웹진 사진풍"], ["illustration", "부드러운 일러스트"], ["diagram", "단순 도해"]], style, setStyle)}
        {!referenceMode ? <><div className={styles.aiLabel}><b>비율</b></div>{chips([["16:9", "16:9"], ["4:3", "4:3"], ["1:1", "1:1"], ["9:16", "9:16"]], ratio, setRatio)}</> : null}
        <small className={styles.aiHint}>실제 환자처럼 보이는 얼굴, 시술 전후 비교, 효과 보장 표현, 장비 이미지 생성 금지. 장비는 정품 사진을 사용합니다.</small>
      </fieldset>
      <div className={styles.aiPick}>
        <div className={styles.aiLabel}><b>고르기</b></div>
        {/* Previews are temporary generated data URLs, not uploaded assets. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className={styles.aiMain} data-ratio={ratio}>{images[selected] ? <img src={images[selected].dataUrl} alt={`AI 생성 후보 ${selected + 1}`} /> : <span>{busy ? "이미지를 만드는 중입니다…" : "만든 이미지 4장이 여기에 나옵니다."}</span>}</div>
        {images.length ? <div className={styles.aiThumbs}>{images.map((image, index) => <button key={index} type="button" aria-pressed={selected === index} aria-label={`후보 ${index + 1}`} onClick={() => setSelected(index)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image.dataUrl} alt="" />
        </button>)}</div> : null}
        {images.length ? <div className={styles.aiRevise}>
          <input aria-label="조금 수정" value={revision} maxLength={1000} disabled={busy} placeholder="고칠 점을 적고 조금 수정" onChange={(event) => setRevision(event.target.value)} />
          <button type="button" className={dialogButton("line", true)} disabled={!canGenerate || !revision.trim()} onClick={() => void generate(true)}>조금 수정</button>
        </div> : null}
        {message ? <p className={styles.aiError} role="alert">{message}</p> : null}
      </div>
    </div>
  </AdminDialog>;
}
