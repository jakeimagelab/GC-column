"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type ClipboardEvent, type ReactNode } from "react";
import { ColumnArticle, type ColumnArticleEditor, type ColumnEditorFieldKind, type FigureLocation } from "@/app/column/[slug]/ColumnArticle";
import { InlineRichText, ColumnSentenceText, BodyText } from "@/components/motion/HighlightedText";
import { getConcernItems, type SiteContent } from "@/content/site-content-types";
import { categories } from "@/content/treatments";
import type { Column, ColumnImageSection, ColumnFigureImage } from "@/content/types";
import type { ColumnRow } from "@/lib/adminColumnStore";
import type { RelatedColumn } from "@/lib/column-display";
import { assessColumn, fillShortAnswer, inlineColumnImage, koreanDate, newArticleSection, numberArticleSections } from "@/lib/adminColumns";
import { findAdRuleWarnings } from "@/lib/adRules";
import { concernKeys } from "@/lib/column-filters";
import { inlineSelectionFormats, stripMotionMarkup, toggleInlineFormat } from "@/lib/motion";
import { saveColumn, uploadColumnImage } from "./columnActions";
import { uploadColumnVideoAsset, isYoutubeShortsUrl } from "@/lib/adminVideoUpload";
import { AdminButton, AdminCard, AdminLink, AdminTooltip, Chip, StatusBadge } from "./ui";
import { ColumnImageDialog } from "./ColumnImageDialog";
import { ColumnFigureEditor } from "./ColumnFigureEditor";
import { ColumnAiImagePanel } from "./ColumnAiImagePanel";
import { recommendKeySentences } from "./columnAiActions";
import type { AiImageCandidate } from "@/lib/aiColumnImages";
import { confirmedKeySentences, figureMarker, getColumnSentences, selectedColumnSentences, splitPastedParagraphs, columnQuoteText, sliceColumnFormatted } from "@/lib/columnWebzine";
import { EditorCoachmark } from "./EditorCoachmark";
import { usePublicationReceipt } from "./PublicationFeedback";
import styles from "./columnEditor.module.css";

type Phase = "saved" | "dirty" | "saving" | "error" | "conflict";

function atPath(column: Column, path: string) {
  const keys = path.split(".");
  const name = keys.pop()!;
  let container = column as unknown as Record<string, unknown>;
  for (const key of keys) container = container[key] as Record<string, unknown>;
  return { container, name };
}

function writeField(column: Column, path: string, value: string) {
  const { container, name } = atPath(column, path);
  container[name] = value;
}

function markWarnings(value: string) {
  const warnings = findAdRuleWarnings(value).sort((a, b) => a.index - b.index);
  if (!warnings.length) return value;
  let end = 0;
  const nodes = warnings.flatMap(({ index, match }) => {
    if (index < end) return [];
    const text = value.slice(end, index);
    end = index + match.length;
    return [text, <mark className={styles.adHighlight} key={index}>{match}</mark>];
  });
  return [...nodes, value.slice(end)];
}

function markText(value: string, rich: boolean) {
  if (!rich) return markWarnings(value);
  const hiddenWarning = !findAdRuleWarnings(value).length && findAdRuleWarnings(stripMotionMarkup(value)).length > 0;
  return hiddenWarning
    ? <mark className={styles.adHighlight}><InlineRichText value={value} showReview /></mark>
    : <InlineRichText value={value} showReview renderText={markWarnings} />;
}

function Field({ path, value, placeholder, kind = "text", paragraphs, onChange, keys = [], onKeySentence, onQuote, renderInsertion }: {
  path: string;
  value: string;
  placeholder: string;
  kind?: ColumnEditorFieldKind;
  paragraphs?: string[];
  onChange: (value: string) => void;
  keys?: string[];
  onKeySentence?: (sentences: string[]) => void;
  onQuote?: (start: number, end: number) => void;
  renderInsertion?: (bodyIndex: number) => ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [selection, setSelection] = useState<{ bold: boolean; highlight: boolean; left: number; top: number } | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const requestedCaret = useRef<number | null>(null);
  const inlineImage = kind === "imageCaption" ? inlineColumnImage.exec(value) : null;
  const shown = inlineImage?.[1] ?? (kind === "subheading" ? value.replace(/^###\s+/, "") : kind === "quote" ? columnQuoteText(value) : value);

  useLayoutEffect(() => {
    const element = textarea.current;
    if (!editing || !element) return;
    if (requestedCaret.current !== null) {
      element.setSelectionRange(requestedCaret.current, requestedCaret.current);
      requestedCaret.current = null;
    }
    if (CSS.supports("field-sizing", "content")) return;
    function resize() {
      if (!element) return;
      element.style.height = "auto";
      element.style.height = `${element.scrollHeight + 2}px`;
    }
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [editing, shown]);

  function update(next: string) {
    if (inlineImage) onChange(`![${next.replace(/[\]\r\n]/g, "")}](${inlineImage[2]})`);
    else if (kind === "subheading") onChange(`### ${next}`);
    else if (kind === "quote") onChange(`> ${next}`);
    else onChange(next);
  }

  function format(marker: "**" | "==") {
    const target = textarea.current;
    if (!target) return;
    target.focus();
    const { selectionStart, selectionEnd } = target;
    const next = toggleInlineFormat(target.value, selectionStart, selectionEnd, marker);
    if (next.value === target.value) return;
    update(next.value);
    requestAnimationFrame(() => {
      target.setSelectionRange(next.start, next.end);
      readSelection(target);
    });
  }

  function paste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (!paragraphs) return;
    const pasted = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
    if (splitPastedParagraphs(pasted).length <= 1) return;
    event.preventDefault();
    const target = event.currentTarget;
    target.setRangeText(pasted, target.selectionStart, target.selectionEnd, "end");
    update(target.value);
  }

  function keyboard(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (paragraphs && event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
      event.preventDefault();
      const target = event.currentTarget;
      target.setRangeText("\n\n", target.selectionStart, target.selectionEnd, "end");
      update(target.value);
      return;
    }
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "b") return;
    event.preventDefault();
    format("**");
  }

  const id = `column-field-${path}`;
  const bodyPath = paragraphs ? path.slice(0, path.lastIndexOf(".")) : undefined;
  const bodyStart = paragraphs ? Number(path.slice(path.lastIndexOf(".") + 1)) : 0;
  const bodyAttributes = paragraphs ? { "data-editor-body": bodyPath, "data-body-start": bodyStart, "data-body-count": paragraphs.length } : {};
  if (kind === "date") return (
    <input id={id} type="date" aria-label="감수일" value={value} className={styles.dateField}
      onChange={(event) => update(event.target.value)} />
  );
  function readSelection(target: HTMLTextAreaElement, pointer?: { clientX: number; clientY: number }) {
    const { selectionStart, selectionEnd } = target;
    if (selectionStart === selectionEnd || !target.value.slice(selectionStart, selectionEnd).trim()) {
      setSelection(null);
      return;
    }
    const formats = inlineSelectionFormats(target.value, selectionStart, selectionEnd);
    const rect = target.getBoundingClientRect();
    setSelection((previous) => ({ ...formats,
      left: pointer ? Math.max(0, Math.min(pointer.clientX - rect.left, rect.width - 210)) : previous?.left ?? 0,
      top: pointer ? Math.max(0, pointer.clientY - rect.top - 24) : previous?.top ?? Math.max(0, 98 - rect.top),
    }));
  }

  function leaveField() {
    setEditing(false);
    setSelection(null);
  }

  if (editing) {
    const props = {
      id, "aria-label": placeholder, placeholder, value: shown, className: styles.inlineInput, ...bodyAttributes,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update(event.target.value),
    };
    return kind === "plain" || kind === "imageCaption" || kind === "subheading"
      ? <input {...props} autoFocus onBlur={leaveField} maxLength={path === "title" ? 180 : undefined} />
      : <span className={styles.activeField} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) leaveField();
      }}>
        <textarea {...props} autoFocus ref={textarea} rows={1} onKeyDown={keyboard}
          onPaste={paste}
          onSelect={(event) => readSelection(event.currentTarget)}
          onKeyUp={(event) => readSelection(event.currentTarget)}
          onPointerUp={(event) => readSelection(event.currentTarget, event)} />
        {selection ? <AdminTooltip className={styles.boldTool} style={{ left: selection.left, top: selection.top }}>
          <button type="button" aria-pressed={selection.bold} onPointerDown={(event) => event.preventDefault()} onClick={() => format("**")} aria-keyshortcuts="Meta+B Control+B">
            <strong>B</strong> 굵게 (⌘B)
          </button>
          {onKeySentence ? <button type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => {
            const target = textarea.current;
            if (!target) return;
            onKeySentence(selectedColumnSentences(target.value, target.selectionStart, target.selectionEnd));
          }}>★ 핵심 문장</button> : null}
          {onQuote ? <button type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => {
            const target = textarea.current;
            if (!target) return;
            onQuote(target.selectionStart, target.selectionEnd);
            setEditing(false); setSelection(null);
          }}>❝ 인용으로</button> : null}
        </AdminTooltip> : null}
      </span>;
  }
  if (paragraphs && renderInsertion) {
    return <div className={styles.bodyGroup} {...bodyAttributes}>
      {paragraphs.map((paragraph, index) => <Fragment key={index}>
        {index > 0 ? renderInsertion(bodyStart + index) : null}
        <button
          id={`column-field-${bodyPath}.${bodyStart + index}`}
          type="button"
          className={`${styles.inlineField} ${styles.bodyField}${paragraph ? "" : ` ${styles.placeholder}`}`}
          aria-label={paragraph ? `${placeholder} 편집` : placeholder}
          onClick={() => {
            requestedCaret.current = index ? paragraphs.slice(0, index).join("\n\n").length + 2 : 0;
            setEditing(true);
          }}
        >{paragraph ? <BodyText value={paragraph} keys={keys} showReview renderText={markWarnings} /> : placeholder}</button>
      </Fragment>)}
    </div>;
  }
  return (
    <button id={id} type="button" className={`${styles.inlineField}${paragraphs ? ` ${styles.bodyField}` : ""}${shown ? "" : ` ${styles.placeholder}`}`}
      {...bodyAttributes}
      aria-label={shown ? `${placeholder} 편집` : placeholder} onClick={() => setEditing(true)}>
      {shown ? paragraphs ? paragraphs.map((paragraph, index) => (
        <span key={index} id={index ? `column-field-${bodyPath}.${bodyStart + index}` : undefined} className={styles.bodyParagraph}>
          {paragraph ? kind === "quote"
            ? <ColumnSentenceText value={columnQuoteText(paragraph)} keys={keys} showReview renderText={markWarnings} lineBlocks={false} />
            : <BodyText value={paragraph} keys={keys} showReview renderText={markWarnings} /> : "\u00a0"}
        </span>
      )) : markText(shown, kind === "text") : placeholder}
    </button>
  );
}

async function uploadFile(file: File) {
  if (file.size <= 3.5 * 1024 * 1024) return file;
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image canvas is unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", .82));
    if (!blob || blob.size > 3.5 * 1024 * 1024 || blob.type !== "image/webp") throw new Error("Image is too large");
    return new File([blob], "column-image.webp", { type: blob.type });
  } finally {
    image.close();
  }
}

function applySpacingFix(change: (mutate: (draft: Column) => void) => void, suggestion: { path: string; before: string; after: string }) {
  change((draft) => {
    const segments = suggestion.path.split(".");
    let node: unknown = draft;
    for (let i = 0; i < segments.length - 1; i++) node = (node as Record<string, unknown>)[segments[i]];
    const key = segments[segments.length - 1];
    const record = node as Record<string, unknown>;
    if (typeof record[key] === "string") record[key] = (record[key] as string).replace(suggestion.before, suggestion.after);
  });
}

function goToField(path: string, match?: string) {
  const sectionIndex = path.match(/^sections\.(\d+)/)?.[1];
  const bodyMatch = path.match(/^((?:sections\.\d+|shortAnswer)\.body)\.(\d+)$/);
  const bodyField = bodyMatch && Array.from(document.querySelectorAll<HTMLElement>("[data-editor-body]")).find((element) => {
    const start = Number(element.dataset.bodyStart);
    const index = Number(bodyMatch[2]);
    return element.dataset.editorBody === bodyMatch[1] && index >= start && index < start + Number(element.dataset.bodyCount);
  });
  const target = document.getElementById(`column-field-${path}`)
    ?? bodyField
    ?? (sectionIndex === undefined ? null : document.getElementById(`editor-section-${sectionIndex}`))
    ?? (path.startsWith("faqs") ? document.getElementById("qa") : document.getElementById("editor-sections"));
  const disclosure = target?.closest("details");
  if (disclosure) disclosure.open = true;
  const mark = match && target ? Array.from(target.querySelectorAll("mark")).find((item) => item.textContent?.includes(match)) : undefined;
  document.querySelector("[data-warning-target]")?.removeAttribute("data-warning-target");
  mark?.setAttribute("data-warning-target", "true");
  (mark ?? target)?.scrollIntoView({ block: "center", behavior: "auto" });
  const focus = target?.closest<HTMLElement>("button, input, textarea") ?? target;
  focus?.focus({ preventScroll: true });
  if (match && (focus instanceof HTMLInputElement || focus instanceof HTMLTextAreaElement)) {
    const index = focus.value.indexOf(match);
    if (index >= 0) focus.setSelectionRange(index, index + match.length);
  }
}

export function ColumnEditor({ row, initialColumn, content, relatedColumns, aiAvailable = false }: { row: ColumnRow; initialColumn: Column; content: SiteContent; relatedColumns: RelatedColumn[]; aiAvailable?: boolean }) {
  const router = useRouter();
  const setReceipt = usePublicationReceipt();
  const automaticAnswer = useRef({ title: !initialColumn.shortAnswer?.title.trim(), body: !initialColumn.shortAnswer?.body.some((value) => value.trim()) });
  const [column, setColumn] = useState<Column>(() => ({ ...initialColumn, shortAnswer: fillShortAnswer(initialColumn, automaticAnswer.current) }));
  const working = useRef<Column>(column);
  const initializedAnswer = Boolean(column.shortAnswer?.title.trim() || column.shortAnswer?.body.some((value) => value.trim())) &&
    JSON.stringify(column.shortAnswer) !== JSON.stringify(initialColumn.shortAnswer);
  const lastSaved = useRef<Column>(initializedAnswer ? initialColumn : column);
  const version = useRef(row.updated_at);
  const saving = useRef(false);
  const halted = useRef(false);
  const [phase, setPhase] = useState<Phase>(initializedAnswer ? "dirty" : "saved");
  const [savedAt, setSavedAt] = useState(row.updated_at);
  const [error, setError] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const insertTarget = useRef<{ sectionId: string; bodyIndex: number } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [chosenSuggestions, setChosenSuggestions] = useState<string[]>([]);
  const [recommending, setRecommending] = useState(false);
  const sectionDrag = useRef<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [videoBusy, setVideoBusy] = useState<"video" | "poster" | null>(null);
  const [videoError, setVideoError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const seoPath = `/admin/settings?tab=column&id=${row.id}`;
  const assessment = useMemo(() => assessColumn(column, koreanDate()), [column]);
  const concerns = getConcernItems(content);
  const aiReviewPath = column.draftOrigin ? assessment.placeholderPath : undefined;
  const blank = !initialColumn.sections.some((section) => section.kind !== "image" && (section.heading || section.body.some(Boolean)));
  const remaining = assessment.checks.filter((check) => !check.ok).length || Number(!assessment.ready);
  const status = phase === "saving" ? "저장 중…" : phase === "saved"
    ? `저장됨 · ${new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(savedAt))}`
    : "저장 안 됨";

  const change = (mutate: (draft: Column) => void) => {
    if (halted.current) return;
    const next = structuredClone(working.current);
    mutate(next);
    next.key_sentences = confirmedKeySentences(next);
    if (next.summary !== working.current.summary || JSON.stringify(next.keyPoints) !== JSON.stringify(working.current.keyPoints)) {
      next.shortAnswer = fillShortAnswer(next, automaticAnswer.current);
    }
    working.current = next;
    setColumn(next);
    if (!saving.current) {
      setError("");
      setPhase("dirty");
    }
  };

  const persist = useCallback(async (publish = false) => {
    if (saving.current || halted.current) return false;
    const snapshot = working.current;
    if (!publish && snapshot === lastSaved.current) return true;
    saving.current = true;
    setPhase("saving");
    setError("");
    try {
      const response = await saveColumn(row.id, version.current, snapshot, publish);
      if (!response.ok) {
        halted.current = Boolean(response.conflict);
        setPhase(response.conflict ? "conflict" : "error");
        setError(response.message);
        return false;
      }
      version.current = response.version;
      lastSaved.current = snapshot;
      setSavedAt(response.version);
      setPhase(working.current === snapshot ? "saved" : "dirty");
      if (response.publishedUrl) {
        setReceipt?.({ id: row.id, href: response.publishedUrl });
        router.push("/admin/columns");
      }
      return true;
    } catch {
      setPhase("error");
      setError("저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.");
      return false;
    } finally {
      saving.current = false;
    }
  }, [row.id, router, setReceipt]);

  useEffect(() => {
    if (phase !== "dirty") return;
    const timeout = window.setTimeout(() => void persist(), 2000);
    return () => window.clearTimeout(timeout);
  }, [column, persist, phase]);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (working.current === lastSaved.current && !saving.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file && !uploading && !halted.current) setSelectedImage(file);
  }

  async function insertImage(details: Pick<ColumnImageSection, "alt" | "caption" | "ratio" | "size" | "source">) {
    if (!selectedImage || uploading || halted.current) return "이미지 파일을 다시 선택해 주세요.";
    setUploading(true);
    try {
      const form = new FormData();
      form.set("image", await uploadFile(selectedImage));
      const result = await uploadColumnImage(row.id, form);
      if (!result.src) return result.message ?? "이미지를 올리지 못했습니다.";
      const { src, width, height } = result;
      addFigure({ src, ...details, width, height }, details.ratio);
    } catch {
      return "이미지를 올리지 못했습니다. 파일 형식과 크기를 확인해 주세요.";
    } finally {
      setUploading(false);
    }
  }

  function addFigure(figure: ColumnFigureImage, ratio: ColumnImageSection["ratio"] = "original") {
    const target = insertTarget.current;
    change((draft) => {
      const section = target && draft.sections.find((item) => item.kind !== "image" && item.id === target.sectionId);
      if (section && section.kind !== "image" && target) {
        section.body.splice(target.bodyIndex, 0, figureMarker(figure));
        section.inlineFigures = [...(section.inlineFigures ?? []), figure];
      } else draft.sections.push({ ...figure, kind: "image", ratio });
    });
    insertTarget.current = null;
  }

  async function insertAiImage(image: AiImageCandidate) {
    if (uploading || halted.current) return "이미지를 다시 선택해 주세요.";
    setUploading(true);
    try {
      const file = new File([await (await fetch(image.dataUrl)).blob()], "ai-image.webp", { type: "image/webp" });
      const form = new FormData(); form.set("image", file); form.set("aiGenerated", "true");
      const result = await uploadColumnImage(row.id, form);
      if (!result.src) return result.message ?? "이미지를 저장하지 못했습니다.";
      addFigure({ src: result.src, width: result.width, height: result.height, size: "body", alt: "", caption: "", source: image.source, aiGenerated: true });
    } catch { return "이미지를 저장하지 못했습니다."; }
    finally { setUploading(false); }
  }

  function openImage(sectionIndex?: number, bodyIndex?: number, ai = false) {
    const section = sectionIndex === undefined ? undefined : working.current.sections[sectionIndex];
    insertTarget.current = section && section.kind !== "image" ? { sectionId: section.id, bodyIndex: bodyIndex ?? section.body.length } : null;
    if (ai) setAiOpen(true); else picker.current?.click();
  }

  function toggleKeySentences(sentences: string[]) {
    if (!sentences.length) return;
    const current = confirmedKeySentences(working.current);
    const selected = sentences.every((sentence) => current.includes(sentence));
    const next = selected ? current.filter((sentence) => !sentences.includes(sentence)) : [...new Set([...current, ...sentences])];
    if (next.length > 3) { setError("핵심 문장은 최대 3개까지 지정할 수 있습니다."); return; }
    change((draft) => { draft.key_sentences = next; });
  }

  async function suggestKeys() {
    if (!aiAvailable || recommending) return;
    setRecommending(true); setChosenSuggestions([]);
    try {
      const result = await recommendKeySentences(row.id, getColumnSentences(working.current));
      if (result.suggestions) setSuggestions(result.suggestions);
      else setError(result.message ?? "추천에 실패했습니다.");
    } finally { setRecommending(false); }
  }

  function focusBody(path: string, index: number) {
    requestAnimationFrame(() => {
      const target = document.getElementById(`column-field-${path}.${index}`);
      if (target instanceof HTMLButtonElement) target.click();
      else target?.focus();
    });
  }

  function insertBody(sectionIndex: number, bodyIndex: number, value: string) {
    const path = `sections.${sectionIndex}.body`;
    editList(path, (items) => items.splice(bodyIndex, 0, value));
    focusBody(path, bodyIndex);
  }

  function editFigure(location: FigureLocation, figure: ColumnFigureImage) {
    change((draft) => {
      const section = draft.sections[location.sectionIndex];
      if (section.kind === "image") draft.sections[location.sectionIndex] = { ...section, ...figure };
      else if (location.attached) section.figure = { ...figure, kind: "image" };
      else if (location.bodyIndex !== undefined) {
        section.body[location.bodyIndex] = figureMarker(figure);
        section.inlineFigures = [...(section.inlineFigures ?? []).filter((item) => item.src !== figure.src), figure];
      }
    });
  }

  function shiftFigure(location: FigureLocation, figure: ColumnFigureImage, direction: -1 | 1) {
    const section = working.current.sections[location.sectionIndex];
    if (section.kind === "image") { moveSection(location.sectionIndex, location.sectionIndex + direction); return; }
    change((draft) => {
      const target = draft.sections[location.sectionIndex];
      if (target.kind === "image") return;
      if (location.attached && direction === -1) {
        target.body.splice(Math.max(0, target.body.length - 1), 0, figureMarker(figure));
        target.inlineFigures = [...(target.inlineFigures ?? []).filter((item) => item.src !== figure.src), figure];
        delete target.figure;
      } else if (location.bodyIndex !== undefined) {
        const to = location.bodyIndex + direction;
        if (to < 0 || to >= target.body.length) return;
        const [value] = target.body.splice(location.bodyIndex, 1);
        target.body.splice(to, 0, value);
      }
    });
  }

  function removeFigure(location: FigureLocation, figure: ColumnFigureImage) {
    change((draft) => {
      const section = draft.sections[location.sectionIndex];
      if (section.kind === "image") { draft.sections.splice(location.sectionIndex, 1); draft.sections = numberArticleSections(draft.sections); }
      else if (location.attached) delete section.figure;
      else if (location.bodyIndex !== undefined) {
        section.body.splice(location.bodyIndex, 1);
        if (!section.body.some((item) => inlineColumnImage.exec(item)?.[2] === figure.src)) section.inlineFigures = section.inlineFigures?.filter((item) => item.src !== figure.src);
      }
    });
  }

  function moveSection(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || to >= working.current.sections.length) return;
    change((draft) => {
      const [section] = draft.sections.splice(from, 1);
      draft.sections.splice(to, 0, section);
      draft.sections = numberArticleSections(draft.sections);
    });
  }

  function field(path: string, value: string, placeholder: string, kind?: ColumnEditorFieldKind) {
    if (kind === "quote") {
      const index = Number(path.slice(path.lastIndexOf(".") + 1));
      const bodyPath = path.slice(0, path.lastIndexOf("."));
      return <Field path={path} value={value} placeholder={placeholder} kind={kind} paragraphs={[columnQuoteText(value)]} keys={confirmedKeySentences(column)} onKeySentence={toggleKeySentences} onChange={(next) => {
        editList(bodyPath, (items) => items.splice(index, 1, ...splitPastedParagraphs(next)));
      }} />;
    }
    return <Field path={path} value={value} placeholder={placeholder} kind={kind} keys={confirmedKeySentences(column)} onKeySentence={path.endsWith(".lead") ? toggleKeySentences : undefined} onChange={(next) => {
      if (path === "shortAnswer.title") automaticAnswer.current.title = false;
      change((draft) => writeField(draft, path, next));
    }} />;
  }

  function editList(path: string, operation: (items: string[]) => void) {
    change((draft) => {
      const { container, name } = atPath(draft, path);
      operation(container[name] as string[]);
    });
  }

  const editor: ColumnArticleEditor = {
    field,
    coachmark: blank ? <EditorCoachmark /> : null,
    imageWarning: (path) => <button className={styles.missingAlt} type="button" onClick={() => goToField(path)}>대체텍스트 없음</button>,
    lines(path, values, placeholder) {
      return <>
        {(values.length ? values : [""]).map((value, index) =>
          <li key={index}>
            {field(`${path}.${index}`, value, placeholder)}
            {values.length ? <button type="button" className={styles.inlineControl} aria-label={`${index + 1}번 줄 삭제`}
              onClick={() => editList(path, (items) => items.splice(index, 1))}>×</button> : null}
          </li>)}
        <li><button className={styles.inlineControl} type="button" onClick={() => editList(path, (items) => items.push(""))}>+ 한 줄 추가</button></li>
      </>;
    },
    faq: {
      field,
      add: () => <AdminButton className={styles.dashedButton} type="button"
        onClick={() => change((draft) => { draft.faqs.push({ q: "", a: "" }); })}>+ 질문 추가</AdminButton>,
      remove: (index) => <button className={styles.inlineControl} type="button" aria-label={`질문 ${index + 1} 삭제`}
        onClick={() => change((draft) => { draft.faqs.splice(index, 1); })}>×</button>,
      review: (index) => <button className={styles.inlineControl} type="button"
        onClick={() => change((draft) => {
          draft.faqs[index].needsReview = undefined;
          draft.faqs[index].summaryNeedsReview = undefined;
        })}>FAQ 검토 완료</button>,
    },
    sectionControls(index) {
      return <div className={styles.sectionHandle} id={`editor-section-${index}`} tabIndex={-1} aria-label={`${index + 1}번 섹션 편집`}>
        <span className={styles.dragGrip} draggable aria-label="섹션 끌어서 이동" title="섹션 끌어서 이동"
          onDragStart={(event) => {
            sectionDrag.current = index;
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(index));
          }} onDragEnd={() => { sectionDrag.current = null; }}>⋮⋮</span>
        <button type="button" aria-label="섹션 위로" disabled={index === 0} onClick={() => moveSection(index, index - 1)}>↑</button>
        <button type="button" aria-label="섹션 아래로" disabled={index === column.sections.length - 1} onClick={() => moveSection(index, index + 1)}>↓</button>
        <button type="button" aria-label="섹션 삭제" onClick={() => {
          if (!window.confirm("이 섹션을 삭제할까요?")) return;
          change((draft) => {
            draft.sections.splice(index, 1);
            draft.sections = numberArticleSections(draft.sections);
          });
        }}>✕</button>
      </div>;
    },
    addSections: () => <div className={styles.blockControls}>
      <AdminButton className={styles.dashedButton} type="button" onClick={() => change((draft) => {
        draft.sections = numberArticleSections([...draft.sections, newArticleSection()]);
      })}>+ 섹션 추가</AdminButton>
      <AdminButton className={styles.dashedButton} type="button" disabled={uploading} onClick={() => openImage()}>{uploading ? "올리는 중…" : "+ 이미지 올리기"}</AdminButton>
      <AdminButton className={styles.dashedButton} type="button" disabled={!aiAvailable || uploading} onClick={() => openImage(undefined, undefined, true)}>✦ AI 이미지 만들기</AdminButton>
      {!aiAvailable ? <small className={styles.aiKeyNotice}>API 키 연결 후 사용 가능</small> : null}
      <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={selectImage} hidden />
    </div>,
    insertionBar: (sectionIndex, bodyIndex) => <div className={styles.insertionBar} tabIndex={0} aria-label="문단 사이 삽입">
      <button type="button" onClick={() => insertBody(sectionIndex, bodyIndex, "")}>+ 문단</button>
      <button type="button" onClick={() => openImage(sectionIndex, bodyIndex)}>+ 그림</button>
      <button type="button" disabled={!aiAvailable} title={aiAvailable ? undefined : "API 키 연결 후 사용 가능"} onClick={() => openImage(sectionIndex, bodyIndex, true)}>+ AI 이미지</button>
      <button type="button" onClick={() => insertBody(sectionIndex, bodyIndex, "> ")}>+ 인용</button>
    </div>,
    figure: (location, figure, number) => {
      const section = column.sections[location.sectionIndex];
      const fieldPath = `sections.${location.sectionIndex}${location.attached ? ".figure" : location.bodyIndex !== undefined ? `.body.${location.bodyIndex}` : ""}`;
      const canMoveUp = section.kind === "image" ? location.sectionIndex > 0 : location.attached ? section.body.length > 0 : (location.bodyIndex ?? 0) > 0;
      const canMoveDown = section.kind === "image" ? location.sectionIndex < column.sections.length - 1 : !location.attached && (location.bodyIndex ?? 0) < section.body.length - 1;
      return <ColumnFigureEditor figure={figure} number={number} fieldPath={fieldPath} onChange={(value) => editFigure(location, value)} canMoveUp={canMoveUp} canMoveDown={canMoveDown} onMove={(direction) => shiftFigure(location, figure, direction)} onDelete={() => removeFigure(location, figure)} />;
    },
    body: (path, start, paragraphs, placeholder) => {
      const body = path.startsWith("sections.");
      const value = paragraphs.join("\n\n");
      return <Field path={`${path}.${start}`} value={value} paragraphs={paragraphs} placeholder={placeholder} keys={confirmedKeySentences(column)} onKeySentence={body ? toggleKeySentences : undefined} renderInsertion={body ? (bodyIndex) => editor.insertionBar(Number(path.split(".")[1]), bodyIndex) : undefined} onQuote={body ? (from, to) => {
        const parts = [
          ...splitPastedParagraphs(sliceColumnFormatted(value, 0, from)),
          `> ${sliceColumnFormatted(value, from, to)}`,
          ...splitPastedParagraphs(sliceColumnFormatted(value, to, value.length)),
        ].filter((part) => part.trim());
        editList(path, (items) => items.splice(start, paragraphs.length, ...parts));
      } : undefined}
        onChange={(next) => {
          if (path === "shortAnswer.body") automaticAnswer.current.body = false;
          editList(path, (items) => items.splice(start, paragraphs.length, ...splitPastedParagraphs(next)));
        }} />;
    },
  };

  const unavailable = phase === "saving" || phase === "conflict" || uploading;

  return (
    <div className={styles.editor}>
      <header className={styles.editorToolbar}>
        <AdminLink variant="ghost" href="/admin/columns" onClick={(event) => {
          if (working.current !== lastSaved.current && !window.confirm("저장되지 않은 수정 내용이 있습니다. 칼럼 목록으로 이동할까요?")) event.preventDefault();
        }}>← 칼럼 목록</AdminLink>
        <span role="status" className={styles.saveStatus}><i aria-hidden="true" data-phase={phase} />{status}</span>
        <div className={styles.toolbarActions}>
          <AdminButton variant="ghost" disabled={unavailable} onClick={async () => {
            if (await persist()) router.push(`/admin/columns/${row.id}/preview`);
          }}>미리보기</AdminButton>
          <AdminButton disabled={unavailable} onClick={() => void persist()}>임시저장</AdminButton>
          <div className={styles.publishAction}>
            <AdminButton variant="primary" disabled={unavailable} onClick={() => {
              if (aiReviewPath) {
                setError("[원장 확인] 항목을 모두 확인하고 수정한 뒤 발행해 주세요.");
                goToField(aiReviewPath);
                return;
              }
              void persist(true);
            }}
              aria-describedby={remaining ? "publish-remaining" : undefined}>발행하기</AdminButton>
            {remaining ? <AdminTooltip id="publish-remaining" className={styles.remainingTip}>
              {remaining}개 항목이 비어있어요. 그래도 발행할 수 있어요.
            </AdminTooltip> : null}
          </div>
        </div>
      </header>
      {error ? <div role="alert" className={styles.editorNotice}>{error}{phase === "conflict" ? <button type="button" onClick={() => {
        if (window.confirm("현재 창의 수정 내용을 버리고 새로고침할까요?")) {
          lastSaved.current = working.current;
          window.location.reload();
        }
      }}>새로고침</button> : null}</div> : null}
      {column.draftOrigin ? <p className={styles.aiDraftNotice}>
        AI 초안 — [원장 확인] 항목을 확인한 뒤 발행하세요{column.draftOrigin === "ai-preview" ? " · 미리보기 모드" : null}
      </p> : null}
      {selectedImage ? <ColumnImageDialog file={selectedImage} onClose={() => setSelectedImage(null)} onInsert={insertImage} /> : null}
      <div className={styles.editorLayout}>
        <div className={styles.editorCanvas} data-admin-article-editor onClickCapture={(event) => {
          if (event.target instanceof Element) {
            const link = event.target.closest("a[href]");
            if (link && !link.getAttribute("href")?.startsWith("#")) event.preventDefault();
          }
        }} onSubmitCapture={(event) => event.preventDefault()}
          onDragOver={(event) => {
            if (sectionDrag.current !== null && event.target instanceof Element && event.target.closest("[data-admin-section]")) {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
            }
          }}
          onDrop={(event) => {
            const from = sectionDrag.current;
            const target = event.target instanceof Element ? event.target.closest("[data-admin-section]") : null;
            if (from === null || !target) return;
            event.preventDefault();
            sectionDrag.current = null;
            moveSection(from, Number(target.getAttribute("data-admin-section")));
          }}>
          <ColumnArticle column={column} content={content} mode="preview" editor={editor} showReview relatedColumns={relatedColumns} />
        </div>
        <aside className={styles.publishPanel} aria-label="발행 점검">
          {aiOpen ? <ColumnAiImagePanel id={row.id} available={aiAvailable} onClose={() => { setAiOpen(false); insertTarget.current = null; }} onInsert={insertAiImage} /> : null}
          <AdminCard heading="핵심 문장 (최대 3개)">
            <ul className={styles.confirmedKeys}>{confirmedKeySentences(column).map((sentence) => <li key={sentence}><span>{sentence}</span><button type="button" aria-label="핵심 문장 해제" onClick={() => toggleKeySentences([sentence])}>×</button></li>)}</ul>
            <AdminButton type="button" disabled={!aiAvailable || recommending} onClick={() => void suggestKeys()}>{recommending ? "추천 중…" : "AI 추천"}</AdminButton>
            {!aiAvailable ? <p className={styles.aiKeyNotice}>API 키 연결 후 사용 가능</p> : null}
            {suggestions.length ? <div className={styles.keySuggestions}>{suggestions.map((sentence) => <label key={sentence}><input type="checkbox" checked={chosenSuggestions.includes(sentence)} onChange={(event) => setChosenSuggestions((current) => event.target.checked ? [...current, sentence] : current.filter((item) => item !== sentence))} />{sentence}</label>)}<AdminButton type="button" disabled={!chosenSuggestions.length} onClick={() => { change((draft) => { draft.key_sentences = chosenSuggestions.slice(0, 3); }); setSuggestions([]); setChosenSuggestions([]); }}>선택한 문장 확정</AdminButton></div> : null}
          </AdminCard>
          <AdminCard heading="발행 설정" className={styles.publishSettings}>
            <fieldset>
              <legend>카테고리</legend>
              <div>{categories.map(({ slug, name }) => <Chip key={slug} name="publish-category" type="radio"
                value={slug} checked={column.categorySlug === slug}
                onChange={() => change((draft) => { draft.categorySlug = slug; })}>{name}</Chip>)}</div>
            </fieldset>
            <fieldset>
              <legend>피부 고민 <small>여러 개 선택</small></legend>
              <div>{concernKeys.map((key, index) => <Chip key={key} checked={column.concerns.includes(key)} onChange={(event) => {
                const checked = event.currentTarget.checked;
                change((draft) => {
                  draft.concerns = checked ? [...draft.concerns, key] : draft.concerns.filter((concern) => concern !== key);
                });
              }}>{concerns[index]?.name ?? key}</Chip>)}</div>
            </fieldset>
            <fieldset>
              <legend>원장 답변 영상 <small>선택 · 세로 9:16 권장</small></legend>
              {videoError ? <p className={styles.videoError} role="alert">{videoError}</p> : null}
              <div className={styles.videoFields}>
                <label>
                  영상 파일 업로드 또는 유튜브 쇼츠 URL
                  <input type="text" placeholder="https://youtube.com/shorts/..." value={column.video?.src ?? ""}
                    onChange={(event) => change((draft) => { draft.video = { ...(draft.video ?? { transcript: "" }), src: event.target.value }; })} />
                </label>
                <input type="file" accept="video/*" disabled={videoBusy !== null} onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  setVideoError(""); setVideoBusy("video");
                  try {
                    const src = await uploadColumnVideoAsset(row.id, file);
                    change((draft) => { draft.video = { ...(draft.video ?? { transcript: "" }), src }; });
                  } catch (error) { setVideoError(error instanceof Error ? error.message : "업로드 실패"); }
                  finally { setVideoBusy(null); }
                }} />
                {column.video?.src ? <p>{isYoutubeShortsUrl(column.video.src) ? "유튜브 쇼츠 연결됨" : "영상 파일 업로드됨"} · <button type="button" onClick={() => change((draft) => { draft.video = undefined; })}>영상 제거</button></p> : null}
                <label>
                  포스터 이미지
                  <input type="file" accept="image/*" disabled={videoBusy !== null} onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    setVideoError(""); setVideoBusy("poster");
                    try {
                      const poster = await uploadColumnVideoAsset(row.id, file);
                      change((draft) => { draft.video = { ...(draft.video ?? { src: "", transcript: "" }), poster }; });
                    } catch (error) { setVideoError(error instanceof Error ? error.message : "업로드 실패"); }
                    finally { setVideoBusy(null); }
                  }} />
                </label>
                <label>
                  영상 제목
                  <input type="text" placeholder="세르프와 써마지, 뭐가 다르냐면요…" value={column.video?.title ?? ""}
                    onChange={(event) => change((draft) => { draft.video = { ...(draft.video ?? { src: "", transcript: "" }), title: event.target.value }; })} />
                </label>
                <label>
                  대본
                  <textarea rows={4} value={column.video?.transcript ?? ""}
                    onChange={(event) => change((draft) => { draft.video = { ...(draft.video ?? { src: "" }), transcript: event.target.value }; })} />
                </label>
                {videoBusy ? <p>{videoBusy === "video" ? "영상 업로드 중…" : "포스터 업로드 중…"}</p> : null}
              </div>
            </fieldset>
          </AdminCard>
          <AdminCard heading="발행 전 확인" actions={remaining ? <StatusBadge status="draft">{remaining}개 남음</StatusBadge> : null}>
            <ul>{assessment.checks.filter((check) => check.label !== "의료광고 표현 점검").map((check) => {
              const state = check.ok ? "complete" : check.path === "title" || check.path === "shortAnswer.title" ||
                check.path === "sections" && check.label === "본문 1개 이상" || check.path === "faqs" || check.path === "reviewedAt" ? "empty" : "invalid";
              return <li key={check.label}>
                <button type="button" className={styles.checkRow} onClick={() => goToField(check.path)}>
                  <span className={styles.checkIcon} data-state={state} aria-hidden="true">{state === "complete" ? "✓" : state === "invalid" ? "✕" : ""}</span>
                  <span>{check.label}</span>
                  <span data-state={state}>{state === "complete" ? "완료" : state === "empty" ? "비어 있음"
                    : check.label === "이미지 대체텍스트·캡션" && assessment.imageIssues.length ? `${assessment.imageIssues.length}개 확인 →` : "확인 필요 →"}</span>
                </button>
              </li>;
            })}</ul>
            {assessment.sourceIssues.length ? <div className={styles.sourceWarnings}><p>이미지 출처 확인 · {assessment.sourceIssues.length}건</p>{assessment.sourceIssues.map((path, index) => <button type="button" key={path} onClick={() => goToField(path)}>그림 {index + 1} 출처 입력 →</button>)}</div> : null}
            {assessment.spacingSuggestions.length ? <div className={styles.sourceWarnings}>
              <p>띄어쓰기 교정 제안 · {assessment.spacingSuggestions.length}건</p>
              {assessment.spacingSuggestions.map((suggestion, index) => (
                <div key={`${suggestion.path}-${index}`}>
                  <button type="button" onClick={() => goToField(suggestion.path, suggestion.before)}>
                    {suggestion.label}: &ldquo;{suggestion.before}&rdquo; → &ldquo;{suggestion.after}&rdquo;
                  </button>
                  <AdminButton type="button" onClick={() => applySpacingFix(change, suggestion)}>적용</AdminButton>
                </div>
              ))}
            </div> : null}
            {assessment.bracketWarnings.length ? <div className={styles.sourceWarnings}>
              <p>괄호 짝이 안 맞는 문장 · {assessment.bracketWarnings.length}건</p>
              {assessment.bracketWarnings.map((warning, index) => (
                <button type="button" key={`${warning.path}-${index}`} onClick={() => goToField(warning.path)}>
                  {warning.label}: {warning.text.length > 40 ? `${warning.text.slice(0, 40)}…` : warning.text} →
                </button>
              ))}
            </div> : null}
          </AdminCard>
          <AdminCard heading="자동 저장" className={styles.autosave}>
            <p>입력을 멈추고 2초 뒤 저장됩니다. 저장된 내용은 창을 닫아도 남습니다.</p>
          </AdminCard>
          <AdminCard heading={`의료광고 표현 점검${assessment.warnings.length ? ` · ${assessment.warnings.length}건` : ""}`}
            className={assessment.warnings.length ? styles.adCheck : undefined}>
            {assessment.warnings.length ? <ul className={styles.warningList} aria-label="검토할 의료광고 표현">{assessment.warnings.map((warning) => (
              <li key={`${warning.path}-${warning.term}`}>
                <mark className={styles.adHighlight}>{warning.match}</mark>
                <p>{warning.reason}</p>
                {warning.suggestion ? <p>예: {warning.suggestion}</p> : null}
                {warning.path === "metaTitle" || warning.path === "metaDescription" ? <button type="button" disabled={unavailable} onClick={async () => {
                  const field = warning.path === "metaTitle" ? "title" : "description";
                  if (await persist()) router.push(`${seoPath}&focus=${field}&term=${encodeURIComponent(warning.match)}`);
                }}>{warning.path === "metaTitle" ? "검색 제목" : "검색 설명"} 위치로 이동 →</button>
                  : <button type="button" onClick={() => goToField(warning.path, warning.match)}>본문 위치로 이동 →</button>}
              </li>
            ))}</ul> : <p>쓰는 동안 자동으로 확인합니다. 아직 걸린 표현이 없습니다.</p>}
          </AdminCard>
          <AdminCard heading="검색 노출">
            <p>제목·설명은 본문에서 자동으로 만듭니다.</p>
            <Link href={seoPath} prefetch={false} onNavigate={(event) => {
              if (!uploading && !saving.current && working.current === lastSaved.current) return;
              event.preventDefault();
              if (!uploading && !saving.current) {
                void persist().then((saved) => {
                  if (saved && working.current === lastSaved.current) router.push(seoPath);
                });
              }
            }}>직접 수정하기</Link>
          </AdminCard>
        </aside>
      </div>
    </div>
  );
}
