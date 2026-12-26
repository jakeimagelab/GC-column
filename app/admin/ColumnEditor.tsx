"use client";

// Column editor (docs/mockups/admin/20-editor-ghost-01 ~ 10). The canvas is
// the published column itself: the same document, markup and CSS, edited in
// place. 모바일 shows the canvas in a phone frame (390/430/768px) while the
// tools stay as on PC; the page's width rules follow the frame's width
// (container queries), so the frame shows exactly what a phone shows.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ChangeEvent, type ReactNode } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { BubbleMenu, FloatingMenu } from "@tiptap/react/menus";
import type { JSONContent } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as PMNode } from "@tiptap/pm/model";
import { columnMyeongjo } from "@/app/fonts";
import type { Column, ColumnFigureImage, ColumnImageSection } from "@/content/types";
import type { ColumnRow } from "@/lib/adminColumnStore";
import type { SiteContent } from "@/content/site-content-types";
import { getConcernItems, getText } from "@/content/site-content-types";
import type { RelatedColumn } from "@/lib/column-display";
import { categories, getCategory, getTreatment, isTreatmentPageOpen, treatments } from "@/content/treatments";
import { SITE_URL } from "@/content/site";
import { concernKeys } from "@/lib/column-filters";
import { columnTrustChips, doctorExperienceYears } from "@/lib/clinicProfile";
import { fillShortAnswer, numberArticleSections } from "@/lib/adminColumns";
import { confirmedKeySentences, getColumnSentences, normalizedSentence, sizedColumnFigure } from "@/lib/columnWebzine";
import { columnToEditorDoc, editorDocToColumn, safeHref, textNode } from "@/lib/columnEditorDoc";
import { PUBLISH_CATEGORIES, columnPublishIssues } from "@/lib/columnPublishCheck";
import { columnArticleStyle } from "@/lib/columnArticleStyle";
import { findAdRuleWarnings } from "@/lib/adRules";
import { uploadColumnVideoAsset } from "@/lib/adminVideoUpload";
import type { AiImageCandidate } from "@/lib/aiColumnImages";
import { ColumnEnding } from "@/app/column/[slug]/ColumnEnding";
import { ColumnFooter } from "@/components/ColumnFooter";
import page from "@/app/column/[slug]/page.module.css";
import { MOVABLE_TYPES, activeBlock, beginBlockDrag, endBlockDrag, columnExtensions, flashRange, ignoreParagraphBreak, insertAfterBlock, moveEditorBlock, requestBlockDelete, splitSelectedParagraph, type DeleteRequest, type SplitRequest } from "./columnEditorExtensions";
import { refreshOrdering, setColumnPageContext } from "./columnEditorViews";
import { changeColumnStatus, readColumnVersions, saveColumn, uploadColumnImage } from "./columnActions";
import { recommendKeySentences } from "./columnAiActions";
import { ColumnImageDialog } from "./ColumnImageDialog";
import { ColumnAiImagePanel } from "./ColumnAiImagePanel";
import { ColumnCropDialog } from "./ColumnCropDialog";
import { ColumnFigureEditor } from "./ColumnFigureEditor";
import { EditorInlineAids } from "./ColumnEditorAids";
import { AdminDialog, ConfirmDialog, PromptDialog, dialogButton, useConfirm } from "./ui/AdminDialog";
import { sectionParagraphs } from "@/lib/sectionText";
import styles from "./columnEditorV2.module.css";

type Version = { id: string; created_at: string; data: Column; kind: string };
type Panel = "main" | "keys" | "seo" | "versions";
type Issue = { level: "block" | "warn"; title: string; sub?: string; note?: string; action: "jump" | "input" | "seo"; from?: number; to?: number; field?: string; label?: string };

const KNOWN_TREATMENT_NAMES = ["세르프", "써마지", "울쎄라"];
const cardItems = [
  { key: "image", title: "이미지", sub: "업로드 · 설명 글로 AI 생성", icon: "▣" },
  { key: "reference", title: "참고 이미지 다듬기", sub: "레퍼런스 → 글로리 톤으로", mobileSub: "참고 사진을 글로리 톤으로", icon: "✦" },
  { key: "video", title: "영상", sub: "원장 인터뷰 · 시술 영상", icon: "▶" },
  { key: "quote", title: "인용", sub: "원장 한마디", icon: "“" },
  { key: "faq", title: "FAQ", sub: "질문 · 답 한 쌍", icon: "?" },
  { key: "section", title: "새 섹션", sub: "번호 · 영문 라벨 · 제목", icon: "01" },
  { key: "divider", title: "구분선", sub: "", icon: "—" },
] as const;
type CardKey = typeof cardItems[number]["key"] | "upload" | "ai";

function useNarrow() {
  return useSyncExternalStore((notify) => {
    const query = window.matchMedia("(max-width: 767px)");
    query.addEventListener("change", notify);
    return () => query.removeEventListener("change", notify);
  }, () => window.matchMedia("(max-width: 767px)").matches, () => false);
}
const framed = () => typeof window !== "undefined" && window.self !== window.top;
function navigateTop(href: string) {
  try { (window.top ?? window).location.assign(href); } catch { window.location.assign(href); }
}
function selectionText(editor: Editor) { return editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, "\n", "\n"); }
function timeLabel(value: string) {
  const date = new Date(value), now = new Date();
  const time = new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" }).format(date);
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
  if (day(date) === day(now)) return `오늘 ${time}`;
  if (day(date) === day(new Date(now.getTime() - 86400000))) return `어제 ${time}`;
  return new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" }).format(date);
}
function josa(word: string, consonant: string, vowel: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 ? consonant : vowel;
}
function snippet(value: string, length = 28) { const flat = value.replace(/\s+/g, " ").trim(); return flat.length > length ? `${flat.slice(0, length)}…` : flat; }

// Where a document position sits, in words: 제목 · 짧은 답 · 01 섹션 · FAQ 2.
function locationOf(doc: PMNode, pos: number) {
  let label = "본문", section = 0, faq = 0;
  doc.forEach((node, offset) => {
    if (node.type.name === "columnSection") section++;
    if (node.type.name === "columnFaq") faq++;
    if (pos < offset || pos > offset + node.nodeSize) return;
    label = node.type.name === "columnTitle" ? "제목" : node.type.name === "shortAnswerBox" ? "짧은 답" : node.type.name === "summaryBox" ? "핵심 요약"
      : node.type.name === "columnSection" ? `${String(section).padStart(2, "0")} 섹션` : node.type.name === "columnFaq" ? `FAQ ${faq}` : "그림";
  });
  return label;
}

// A block's place in the document (child indexes) as ProseMirror positions.
function positionOf(doc: PMNode, path: number[], range?: [number, number]) {
  let node = doc, start = 0;
  for (const index of path) {
    if (index >= node.childCount) return { from: doc.content.size, to: doc.content.size };
    for (let i = 0; i < index; i++) start += node.child(i).nodeSize;
    node = node.child(index);
    start++; // into the block
  }
  if (range) return { from: start + range[0], to: start + range[1] };
  if (node.isTextblock) return { from: start, to: start };
  return { from: start - 1, to: start - 1 + node.nodeSize };
}

function publishIssues(editor: Editor | null, column: Column) {
  const issues: Issue[] = [];
  const failed = new Set<string>();
  const add = (category: string, issue: Issue) => { failed.add(category); issues.push(issue); };
  if (!editor) return { issues, passed: [] as string[] };
  const doc = editor.state.doc;
  // What the server checks as well before it publishes (lib/columnPublishCheck.ts).
  for (const { category, path, range, ...issue } of columnPublishIssues(column, editor.getJSON())) {
    add(category, { ...issue, ...(path ? positionOf(doc, path, range) : {}) });
  }
  const adCounts = new Map<string, Issue & { count: number }>();
  const adWarning = (match: string, issue: Issue) => {
    const entry = adCounts.get(match);
    if (entry) entry.count++; else adCounts.set(match, { ...issue, count: 1 });
  };
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      const text = node.textBetween(0, node.content.size, "", "\n");
      for (const warning of findAdRuleWarnings(text)) adWarning(warning.match, { level: "warn", title: "", action: "jump", from: pos + 1 + warning.index, to: pos + 1 + warning.index + warning.match.length, sub: locationOf(doc, pos) });
      return false;
    }
    const data = node.attrs.data as Record<string, unknown> | null;
    if (!data) return true;
    for (const warning of findAdRuleWarnings(Object.values(data).filter((value) => typeof value === "string").join("\n"))) adWarning(warning.match, { level: "warn", title: "", action: "jump", from: pos, to: pos + node.nodeSize, sub: locationOf(doc, pos) });
    if (node.type.name === "columnFigure" && data.kind !== "layers") {
      if (!String(data.source ?? "").trim()) add("그림 출처", { level: "warn", title: "그림 출처가 비어 있어요", sub: `${locationOf(doc, pos)} · ${snippet(String(data.caption ?? "")) || "그림"}`, action: "jump", from: pos, to: pos + node.nodeSize });
      // Outside a section an empty caption keeps the page closed: listed above.
      if (!String(data.caption ?? "").trim() && doc.resolve(pos).depth) add("그림 출처", { level: "warn", title: "그림 설명이 비어 있어요", sub: locationOf(doc, pos), action: "jump", from: pos, to: pos + node.nodeSize });
    }
    return false;
  });
  const settingsFields: [string, string, string, Issue["action"]][] = [
    ["summary", "칼럼 요약", column.summary, "input"], ["judgement.recommend", "권하는 경우", column.judgement.recommend.join("\n"), "input"],
    ["judgement.notRecommend", "권하지 않는 경우", column.judgement.notRecommend.join("\n"), "input"], ["precautions", "주의사항", column.precautions.join("\n"), "input"],
    ["metaTitle", "검색 제목", column.metaTitle ?? "", "seo"], ["metaDescription", "검색 설명", column.metaDescription ?? "", "seo"],
  ];
  for (const [field, label, value, action] of settingsFields) {
    for (const warning of findAdRuleWarnings(value)) adWarning(warning.match, { level: "warn", title: "", sub: `${label} (설정)`, action, field });
  }
  for (const [match, issue] of adCounts) add("의료광고 표현", { ...issue, title: `"${match}" 표현 ${issue.count}곳 (의료광고)` });
  const reviewed = column.reviewedAt && /^\d{4}-\d{2}-\d{2}$/.test(column.reviewedAt) && !Number.isNaN(Date.parse(column.reviewedAt));
  if (!reviewed) add("감수일", { level: "warn", title: "원장 감수일이 비어 있어요", action: "input", field: "reviewedAt", label: "입력" });
  const categories = [...PUBLISH_CATEGORIES, "감수일", "그림 출처", "의료광고 표현"];
  issues.sort((a, b) => (a.level === b.level ? 0 : a.level === "block" ? -1 : 1));
  return { issues, passed: categories.filter((category) => !failed.has(category)) };
}

function paragraphsOf(column: Column) {
  return column.sections.flatMap((section) => section.kind === "image" ? [section.caption] : [section.heading, ...sectionParagraphs(section)]).map((value) => value.trim()).filter(Boolean);
}
// Paragraph-level difference: what the old version had that is gone now
// (green) and what was written after it (red).
function versionDiff(before: string[], after: string[]) {
  const table = Array.from({ length: before.length + 1 }, () => new Array<number>(after.length + 1).fill(0));
  for (let i = before.length - 1; i >= 0; i--) for (let j = after.length - 1; j >= 0; j--) table[i][j] = before[i] === after[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const rows: { kind: "same" | "old" | "new"; text: string }[] = [];
  let i = 0, j = 0;
  while (i < before.length && j < after.length) {
    if (before[i] === after[j]) { rows.push({ kind: "same", text: before[i] }); i++; j++; }
    else if (table[i + 1][j] >= table[i][j + 1]) rows.push({ kind: "old", text: before[i++] });
    else rows.push({ kind: "new", text: after[j++] });
  }
  while (i < before.length) rows.push({ kind: "old", text: before[i++] });
  while (j < after.length) rows.push({ kind: "new", text: after[j++] });
  return rows;
}

function Tool({ children, onClick, active, disabled, label, className }: { children: ReactNode; onClick: () => void; active?: boolean; disabled?: boolean; label?: string; className?: string }) {
  return <button type="button" className={className} aria-label={label} disabled={disabled} aria-pressed={active} onMouseDown={(event) => event.preventDefault()} onClick={onClick}>{children}</button>;
}

const DEVICE_WIDTHS = [390, 430, 768] as const;
const DOC_MISMATCH = "이 칼럼의 편집 문서와 원문이 서로 다릅니다(편집기 밖에서 원문이 바뀐 것으로 보입니다). 화면에 보이는 편집 문서가 실제 웹에 표시되며, 저장하면 원문도 이 문서 기준으로 다시 맞춰집니다. 내용을 확인한 뒤 저장해 주세요.";

export function ColumnEditor({ row, initialColumn, content, relatedColumns, aiAvailable = false, imageAiAvailable = false, docMismatch = false }: { row: ColumnRow; initialColumn: Column; content: SiteContent; relatedColumns: RelatedColumn[]; aiAvailable?: boolean; imageAiAvailable?: boolean; docMismatch?: boolean }) {
  const [column, setColumn] = useState(() => initialColumn.editorDoc ? initialColumn : { ...initialColumn, shortAnswer: fillShortAnswer(initialColumn, { title: !initialColumn.shortAnswer?.title.trim(), body: !initialColumn.shortAnswer?.body.some(p => p.trim()) }) });
  const working = useRef(column);
  const saved = useRef(column);
  const version = useRef(row.updated_at);
  const busy = useRef(false), conflict = useRef(false);
  const [phase, setPhase] = useState<"saved" | "dirty" | "saving" | "error" | "conflict">("saved");
  const [message, setMessage] = useState(docMismatch ? DOC_MISMATCH : "");
  const [savedAt, setSavedAt] = useState(row.updated_at);
  const narrow = useNarrow();
  const [inFrame, setInFrame] = useState(false);
  const [viewport, setViewport] = useState<"pc" | "mobile">("pc");
  const [deviceWidth, setDeviceWidth] = useState<typeof DEVICE_WIDTHS[number]>(390);
  const mobileView = viewport === "mobile" && !narrow;
  const deviceRef = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [showPassed, setShowPassed] = useState(false);
  const [cards, setCards] = useState<{ slash: boolean; imageChoice?: boolean } | null>(null);
  const [emphasisOpen, setEmphasisOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [deleteRequest, setDeleteRequest] = useState<DeleteRequest | null>(null);
  const [splitPrompt, setSplitPrompt] = useState<SplitRequest | null>(null);
  const [videoOpen, setVideoOpen] = useState(false);
  const [figureEdit, setFigureEdit] = useState<number | null>(null);
  const [figureCrop, setFigureCrop] = useState<number | null>(null);
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionsMessage, setVersionsMessage] = useState("");
  const [preview, setPreview] = useState<Version | null>(null);
  const [ai, setAi] = useState<{ selected: string; context: string; reference: boolean } | null>(null);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [suggestedKeys, setSuggestedKeys] = useState<string[]>([]);
  const [handle, setHandle] = useState<{ pos: number; type: string; top: number; left: number } | null>(null);
  const [, rerender] = useState(0);
  const [confirm, confirmElement] = useConfirm();
  const fileInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const figureInput = useRef<HTMLInputElement>(null);
  // The figure waiting for its new picture (바꾸기), followed through edits.
  const replaceTarget = useRef<{ pos: number; src: string } | null>(null);
  const replacing = useRef(false);
  // A notice about it, which autosaving must not clear.
  const figureNotice = useRef("");
  const canvasRef = useRef<HTMLDivElement>(null);
  const imageTarget = useRef<number | undefined>(undefined);
  const aiTarget = useRef<number | undefined>(undefined);
  const handleHover = useRef(false);

  useEffect(() => { setInFrame(framed()); }, []);
  const switchViewport = (next: "pc" | "mobile") => { setViewport(next); setHandle(null); };

  const editDoc = useCallback((doc: JSONContent) => {
    if (conflict.current) return;
    const next = editorDocToColumn(doc, working.current);
    next.sections = numberArticleSections(next.sections);
    // ProseMirror keeps attrs in null-prototype objects, which server actions
    // refuse; send a plain copy.
    next.editorDoc = structuredClone(doc);
    next.key_sentences = confirmedKeySentences(next);
    working.current = next; setColumn(next);
    if (!busy.current) setPhase("dirty");
  }, []);
  // Menu props must keep their identity: TipTap re-sends them to the plugin
  // (a transaction) whenever they change.
  const bubbleShow = useCallback(({ editor, state }: { editor: Editor; state: Editor["state"] }) => !state.selection.empty && editor.isEditable && !(state.selection instanceof NodeSelection) && !!selectionText(editor).trim(), []);
  // In the phone frame the text tools sit beside the frame, at the height of
  // the selection, so they never cover the text being edited.
  const bubbleOptions = useMemo(() => ({ placement: mobileView ? "right-start" as const : "top" as const, offset: 10, onHide: () => setEmphasisOpen(false) }), [mobileView]);

  const plusShow = useCallback(({ state }: { state: Editor["state"] }) => {
    const { $from, empty } = state.selection;
    return empty && $from.parent.type.name === "paragraph" && ($from.parent.content.size === 0 || /^\/\S{0,8}$/.test($from.parent.textContent)) && ["columnSection", "shortAnswerBox"].includes($from.node($from.depth - 1).type.name);
  }, []);
  const plusOptions = useMemo(() => ({ placement: "left-start" as const, offset: { mainAxis: 18, crossAxis: 0 }, onHide: () => setCards(null) }), []);
  const editor = useEditor({
    extensions: columnExtensions(), content: columnToEditorDoc(working.current), immediatelyRender: false, shouldRerenderOnTransaction: false,
    editorProps: { attributes: { spellcheck: "false", "aria-label": "칼럼 본문 편집기", class: page.docFlow } },
    onCreate: ({ editor }) => requestAnimationFrame(() => { if (!editor.isDestroyed) refreshOrdering(editor); }),
    onUpdate: ({ editor }) => { editDoc(editor.getJSON()); refreshOrdering(editor); },
    onSelectionUpdate: () => rerender(n => n + 1),
    onTransaction: ({ transaction }) => {
      if (transaction.docChanged) {
        if (imageTarget.current !== undefined) imageTarget.current = transaction.mapping.map(imageTarget.current, 1);
        const target = replaceTarget.current;
        if (target) {
          // No longer one block of its own: moved or deleted.
          const pos = transaction.mapping.map(target.pos, 1);
          replaceTarget.current = transaction.mapping.map(target.pos + 1, -1) - pos === 1 ? { ...target, pos } : null;
        }
        if (aiTarget.current !== undefined) aiTarget.current = transaction.mapping.map(aiTarget.current, 1);
      }
      rerender(n => n + 1);
    },
  }, [row.id]);

  const bubbleReference = useCallback(() => {
    const device = deviceRef.current;
    if (!mobileView || !device || !editor || editor.isDestroyed) return null;
    const top = editor.view.coordsAtPos(editor.state.selection.from).top;
    // Right of the block tools (which sit next to the frame at the block's top).
    const rect = new DOMRect(device.getBoundingClientRect().right + 160, top, 0, 0);
    return { getBoundingClientRect: () => rect, getClientRects: () => [rect] };
  }, [editor, mobileView]);
  // Menus live in the canvas, outside the phone frame (which clips its page).
  const menuHost = useCallback(() => canvasRef.current ?? document.body, []);
  // Things the canvas shows around the text (cover, byline, video, chips).
  const actions = useRef({ changeCover: () => {}, changeVideo: () => {}, editFigure: (pos: number) => { void pos; }, cropFigure: (pos: number) => { void pos; }, replaceFigure: (pos: number) => { void pos; }, requestDelete: (from: number, to: number, type: string) => { void from; void to; void type; } });
  actions.current.changeCover = () => coverInput.current?.click();
  actions.current.changeVideo = () => setVideoOpen(true);
  actions.current.editFigure = (pos) => setFigureEdit(pos);
  actions.current.cropFigure = (pos) => setFigureCrop(pos);
  actions.current.replaceFigure = (pos) => chooseReplacement(pos);
  actions.current.requestDelete = (from, to, type) => { if (editor) requestBlockDelete(editor, from, to, type); };
  const keys = useMemo(() => confirmedKeySentences(column), [column]);
  const relatedTreatments = useMemo(() => column.treatmentSlugs.flatMap((slug) => { const treatment = getTreatment(slug); return treatment ? [treatment] : []; }), [column.treatmentSlugs]);
  const decorationKey = JSON.stringify([keys, relatedTreatments.map((t) => t.slug), column.shortAnswer?.eyebrow]);
  useEffect(() => {
    if (!editor) return;
    setColumnPageContext(editor, {
      column, content, categoryEn: getCategory(column.categorySlug)?.nameEn ?? "", years: doctorExperienceYears(content), trustChips: columnTrustChips(content), keys,
      verdictNames: relatedTreatments.flatMap((treatment) => KNOWN_TREATMENT_NAMES.filter((name) => treatment.name.includes(name))),
      primaryTreatmentName: column.primaryTreatment ? getTreatment(column.primaryTreatment)?.name : undefined,
      faq: { eyebrow: getText(content, "column.detail.faq.eyebrow"), title: getText(content, "column.detail.faq.title"), meta: getText(content, "column.detail.faq.meta"), answerLabel: getText(content, "column.detail.faq.answerLabel") },
      tableHint: getText(content, "column.detail.table.scrollHint"),
      actions: { changeCover: () => actions.current.changeCover(), changeVideo: () => actions.current.changeVideo(), editFigure: (pos) => actions.current.editFigure(pos), cropFigure: (pos) => actions.current.cropFigure(pos), replaceFigure: (pos) => actions.current.replaceFigure(pos), requestDelete: (from, to, type) => actions.current.requestDelete(from, to, type) },
    });
  }, [editor, column, content, keys, relatedTreatments]);
  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta("columnContext", decorationKey).setMeta("addToHistory", false));
  }, [editor, decorationKey]);
  useEffect(() => {
    if (!splitPrompt) return;
    const close = () => setSplitPrompt(null);
    window.addEventListener("scroll", close, { once: true });
    return () => window.removeEventListener("scroll", close);
  }, [splitPrompt]);
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const onDelete = (event: Event) => setDeleteRequest((event as CustomEvent<DeleteRequest>).detail);
    const onSplit = (event: Event) => setSplitPrompt((event as CustomEvent<SplitRequest>).detail);
    dom.addEventListener("column-editor-delete", onDelete);
    dom.addEventListener("column-editor-split", onSplit);
    return () => { dom.removeEventListener("column-editor-delete", onDelete); dom.removeEventListener("column-editor-split", onSplit); };
  }, [editor]);

  const updateMeta = (mutation: (next: Column) => void) => {
    if (conflict.current) return;
    const next = structuredClone(working.current); mutation(next);
    if (editor && JSON.stringify(next.key_sentences) !== JSON.stringify(working.current.key_sentences)) { editor.view.dispatch(editor.state.tr.setDocAttribute("keySentences", next.key_sentences ?? [])); return; }
    working.current = next; setColumn(next); if (!busy.current) setPhase("dirty");
  };
  const persist = useCallback(async (publish = false) => {
    if (busy.current || conflict.current) return false;
    const snapshot = working.current;
    if (!publish && snapshot === saved.current) return true;
    busy.current = true; setPhase("saving"); setMessage((current) => current && current === figureNotice.current ? current : "");
    try {
      const result = await saveColumn(row.id, version.current, snapshot, publish);
      if (!result.ok) { conflict.current = !!result.conflict; setPhase(result.conflict ? "conflict" : "error"); setMessage(result.message); return false; }
      version.current = result.version; saved.current = snapshot; setSavedAt(result.version);
      setPhase(working.current === snapshot ? "saved" : "dirty");
      if (result.publishedUrl) {
        try { sessionStorage.setItem("glory-publication-receipt", JSON.stringify({ id: row.id, href: result.publishedUrl })); } catch {}
        navigateTop("/admin/columns");
      }
      return true;
    } catch { setPhase("error"); setMessage("저장하지 못했습니다. 다시 시도해 주세요."); return false; }
    finally { busy.current = false; }
  }, [row.id]);
  useEffect(() => {
    if (phase !== "dirty") return;
    const timer = setTimeout(() => void persist(), 1800);
    return () => clearTimeout(timer);
  }, [column, phase, persist]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (working.current !== saved.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // Hover handle: ⠿ drag · ↑ · ↓ · ✕ next to the block under the pointer
  // (on phones, next to the block being edited).
  const placeHandle = useCallback((pos: number) => {
    if (!editor || !canvasRef.current) return;
    const node = editor.state.doc.nodeAt(pos);
    let dom = editor.view.nodeDOM(pos) as HTMLElement | null;
    if (!node || !dom) { setHandle(null); return; }
    if (node.type.name === "columnSection") dom = dom.querySelector<HTMLElement>("[data-editor-section-head]") ?? dom;
    const box = dom.getBoundingClientRect(), frame = canvasRef.current.getBoundingClientRect();
    if (mobileView && deviceRef.current) {
      // Phone frame: beside the frame, never over the text.
      setHandle({ pos, type: node.type.name, top: box.top - frame.top, left: deviceRef.current.getBoundingClientRect().right - frame.left + 14 });
      return;
    }
    const roomy = box.left - frame.left >= 150;
    setHandle({ pos, type: node.type.name, top: box.top - frame.top + (roomy ? 2 : -38), left: roomy ? box.left - frame.left - 142 : Math.max(8, box.right - frame.left - 132) });
  }, [editor, mobileView]);
  const blockAt = useCallback((x: number, y: number) => {
    if (!editor) return null;
    const found = editor.view.posAtCoords({ left: x, top: y });
    if (!found) return null;
    const doc = editor.state.doc;
    if (found.inside >= 0) { const node = doc.nodeAt(found.inside); if (node?.isAtom && MOVABLE_TYPES.has(node.type.name)) return found.inside; }
    const $pos = doc.resolve(found.pos);
    for (let depth = $pos.depth; depth > 0; depth--) if (MOVABLE_TYPES.has($pos.node(depth).type.name)) return $pos.before(depth);
    return null;
  }, [editor]);
  useEffect(() => {
    if (!editor || narrow) return;
    const surface = canvasRef.current;
    if (!surface) return;
    let frame = 0;
    const move = (event: MouseEvent) => {
      if (handleHover.current) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = editor.view.dom.getBoundingClientRect();
        const pos = blockAt(Math.min(Math.max(event.clientX, rect.left + 8), rect.right - 8), event.clientY);
        if (pos === null) setHandle(null); else placeHandle(pos);
      });
    };
    const leave = () => { setTimeout(() => { if (!handleHover.current) setHandle(null); }, 200); };
    surface.addEventListener("mousemove", move);
    surface.addEventListener("mouseleave", leave);
    return () => { surface.removeEventListener("mousemove", move); surface.removeEventListener("mouseleave", leave); cancelAnimationFrame(frame); };
  }, [editor, narrow, blockAt, placeHandle]);
  const activeMovable = useMemo(() => {
    if (!editor || !narrow) return null;
    const selection = editor.state.selection;
    if (selection instanceof NodeSelection && MOVABLE_TYPES.has(selection.node.type.name)) return selection.from;
    const $from = selection.$from;
    for (let depth = $from.depth; depth > 0; depth--) if (MOVABLE_TYPES.has($from.node(depth).type.name)) return $from.before(depth);
    return null;
    // The selection changes with every transaction (rerender counter).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, narrow, editor?.state]);
  useEffect(() => { if (narrow) { if (activeMovable === null) setHandle(null); else placeHandle(activeMovable); } }, [narrow, activeMovable, placeHandle]);
  const startDrag = (event: React.DragEvent) => { if (editor && handle) beginBlockDrag(editor, handle.pos, event.dataTransfer); };

  const openAi = (reference = false) => {
    if (!editor || (!aiAvailable && !imageAiAvailable)) return;
    const block = activeBlock(editor);
    const selected = selectionText(editor);
    const context = block ? editor.state.doc.textBetween(Math.max(0, block.pos - 1500), Math.min(editor.state.doc.content.size, block.pos + block.node.nodeSize + 1500), "\n") : selected;
    aiTarget.current = block ? block.pos + block.node.nodeSize : editor.state.doc.content.size;
    setAi({ selected, context, reference }); setCards(null); setMoreOpen(false);
  };
  async function storeImage(file: File, details: Partial<ColumnImageSection>, aiImage = false) {
    if (!editor || imageBusy) return "이미지 업로드 중입니다.";
    setImageBusy(true);
    try {
      const form = new FormData(); form.set("image", file); if (aiImage) form.set("aiGenerated", "true");
      const result = await uploadColumnImage(row.id, form);
      if (!result.src) return result.message ?? "이미지 업로드 실패";
      const data: ColumnFigureImage = { src: result.src, alt: details.alt ?? "", caption: details.caption ?? "", size: details.size ?? "body", source: details.source, width: result.width, height: result.height, aiGenerated: aiImage || undefined };
      const desired = aiImage ? aiTarget.current : imageTarget.current;
      const pos = desired !== undefined && desired <= editor.state.doc.content.size ? desired : undefined;
      if (!insertAfterBlock(editor, { type: "columnFigure", attrs: { data, placement: "inline", hadMetadata: true } }, pos)) return "그림을 넣을 위치를 선택해 주세요.";
      setSelectedImage(null);
    } catch { return "이미지를 올리지 못했습니다."; }
    finally { setImageBusy(false); }
  }
  async function changeCover(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setImageBusy(true); setMessage("배경 사진을 올리는 중입니다…");
    try {
      const form = new FormData(); form.set("image", file);
      const result = await uploadColumnImage(row.id, form);
      if (!result.src) { setMessage(result.message ?? "사진을 올리지 못했습니다."); return; }
      updateMeta((next) => { next.heroImage = result.src; });
      setMessage("");
    } catch { setMessage("사진을 올리지 못했습니다."); }
    finally { setImageBusy(false); }
  }
  function chooseReplacement(pos: number) {
    const node = editor?.state.doc.nodeAt(pos);
    if (replacing.current || imageBusy || conflict.current || node?.type.name !== "columnFigure") return;
    replaceTarget.current = { pos, src: String(node.attrs.data?.src ?? "") };
    figureInput.current?.click();
  }
  // Only the picture changes: its place, size, caption, 대체텍스트 and pins stay.
  // What belonged to the old picture (crop, source, AI mark) goes. The old file
  // is kept for 되돌리기 and earlier versions.
  async function replaceFigure(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !editor || replacing.current) return;
    const tell = (text: string) => { figureNotice.current = text; setMessage(text); };
    replacing.current = true; setImageBusy(true); tell("그림을 바꾸는 중입니다…");
    try {
      if (file.size > 3.5 * 1024 * 1024) { tell("그림을 바꾸지 못했습니다. 3.5MB 이하의 이미지를 선택해 주세요."); return; }
      const form = new FormData(); form.set("image", file);
      const result = await uploadColumnImage(row.id, form);
      if (!result.src) { tell(`그림을 바꾸지 못했습니다. ${result.message ?? "잠시 후 다시 시도해 주세요."}`); return; }
      const target = replaceTarget.current;
      const node = target && !editor.isDestroyed ? editor.state.doc.nodeAt(target.pos) : null;
      if (conflict.current || !target || node?.type.name !== "columnFigure" || node.attrs.data?.src !== target.src) { tell("올리는 동안 그림이 옮겨지거나 지워져 바꾸지 않았습니다. 다시 시도해 주세요."); return; }
      const { original, crop, aiGenerated, source, ...kept } = node.attrs.data as ColumnFigureImage;
      void original; void crop; void aiGenerated; void source;
      // Some older pictures get their size from their file (sizedColumnFigure).
      const data: ColumnFigureImage = { ...kept, size: sizedColumnFigure(node.attrs.data as ColumnFigureImage).size, src: result.src, width: result.width, height: result.height };
      editor.view.dispatch(closeHistory(editor.state.tr).setNodeMarkup(target.pos, undefined, { ...node.attrs, data }));
      editor.view.dispatch(closeHistory(editor.state.tr));
      tell(`그림을 바꿨습니다. 대체텍스트와 출처를 확인해 주세요.${kept.pins?.length ? " 번호 핀 위치도 확인해 주세요." : ""}`);
    } catch { tell("그림을 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요."); }
    finally { replacing.current = false; replaceTarget.current = null; setImageBusy(false); }
  }
  const nearestSectionEnd = () => {
    if (!editor) return undefined;
    const $from = editor.state.selection.$from;
    for (let depth = $from.depth; depth > 0; depth--) if ($from.node(depth).type.name === "columnSection") return $from.after(depth);
    return undefined;
  };
  // One undo step of its own, so 되돌리기 brings back exactly the picture before.
  const applyCrop = (pos: number, before: ColumnFigureImage, data: ColumnFigureImage) => {
    const node = editor?.state.doc.nodeAt(pos);
    if (!editor || conflict.current || node?.type.name !== "columnFigure" || node.attrs.data?.src !== before.src) return "사진의 위치가 바뀌었습니다. 창을 닫고 다시 열어 주세요.";
    editor.view.dispatch(closeHistory(editor.state.tr).setNodeMarkup(pos, undefined, { ...node.attrs, data }));
    editor.view.dispatch(closeHistory(editor.state.tr));
  };
  const chooseCard = (key: CardKey) => {
    if (!editor) return;
    if (isSlash) {
      const $pos = editor.state.selection.$from;
      if (/^\//.test($pos.parent.textContent)) editor.chain().deleteRange({ from: $pos.start(), to: $pos.end() }).run();
    }
    if (key === "image") { setCards({ slash: false, imageChoice: true }); return; }
    setCards(null);
    const block = activeBlock(editor);
    const empty = block && block.node.type.name === "paragraph" && !block.node.content.size;
    if (key === "upload") { imageTarget.current = block ? block.pos + block.node.nodeSize : undefined; fileInput.current?.click(); return; }
    if (key === "ai" || key === "reference") { openAi(key === "reference"); return; }
    if (key === "video") { setVideoOpen(true); return; }
    if (key === "quote") {
      if (empty) editor.chain().focus().setNode("pullQuote").run();
      else insertAfterBlock(editor, textNode("pullQuote"));
      return;
    }
    if (key === "divider") { insertAfterBlock(editor, { type: "columnDivider" }); return; }
    if (key === "faq") {
      const at = editor.state.doc.content.size;
      editor.chain().focus().insertContentAt(at, { type: "columnFaq", attrs: { data: { q: "", a: "", needsReview: true } } }).run();
      requestAnimationFrame(() => { const dom = editor.view.nodeDOM(at); if (dom instanceof HTMLElement) { dom.scrollIntoView({ block: "center" }); dom.querySelector("textarea")?.focus(); } });
      return;
    }
    if (key === "section") {
      const at = nearestSectionEnd() ?? editor.state.doc.content.size;
      const section = { type: "columnSection", attrs: { meta: { id: `section-${crypto.randomUUID()}`, no: "01", kind: "section" } }, content: [textNode("sectionHeader"), textNode("paragraph")] };
      editor.chain().insertContentAt(at, section).setTextSelection(at + 2).scrollIntoView().focus().run();
    }
  };
  const toggleKey = () => {
    if (!editor) return;
    const selected = normalizedSentence(selectionText(editor)), all = getColumnSentences(column);
    const matches = all.filter(s => normalizedSentence(s).includes(selected) || selected.includes(normalizedSentence(s))).slice(0, 3);
    if (!selected || !matches.length) { setMessage("핵심 문장 전체 또는 문장 안의 글자를 본문에서 선택하세요."); return; }
    updateMeta(next => {
      const current = confirmedKeySentences(next), exists = matches.every(s => current.includes(s));
      const updated = exists ? current.filter(s => !matches.includes(s)) : [...new Set([...current, ...matches])];
      if (updated.length <= 3) next.key_sentences = updated; else setMessage("핵심 문장은 최대 3개까지 지정할 수 있습니다.");
    });
  };
  const insertSelectionAsQuote = () => {
    if (!editor) return;
    if (selectionText(editor)) splitSelectedParagraph(editor);
    editor.chain().focus().setNode("pullQuote").run();
  };
  const applyLink = (value: string) => {
    if (!editor) return;
    setLinkOpen(false);
    if (!value.trim()) editor.chain().focus().unsetLink().run();
    else if (safeHref(value)) editor.chain().focus().setLink({ href: value.trim() }).run();
    else setMessage("https:// 또는 /로 시작하는 주소를 입력하세요.");
  };
  const emphasis = (kind: string) => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (kind === "highlight") chain.toggleHighlight().run();
    else if (kind === "bold") chain.toggleBold().run();
    else if (kind === "accent") chain.toggleMark("accent").run();
    else if (kind === "underline") chain.toggleUnderline().run();
    else if (kind === "lead") chain.toggleMark("leadEmphasis").run();
    else if (kind === "clear") chain.unsetAllMarks().run();
    else if (kind === "quote") { const { from, to } = editor.state.selection; if (from < to) editor.view.dispatch(editor.state.tr.insertText("”", to).insertText("“", from)); }
    setEmphasisOpen(false);
  };
  const jumpTo = (issue: Issue) => {
    setPublishOpen(false);
    if (issue.action !== "jump") { openSettings(issue.action === "seo" ? "seo" : "main", issue.field); return; }
    if (!editor || issue.from === undefined) return;
    const doc = editor.state.doc;
    const from = Math.min(issue.from, doc.content.size), to = Math.min(issue.to ?? from, doc.content.size);
    const node = doc.nodeAt(from);
    requestAnimationFrame(() => {
      if (node && !node.isText && to === from + node.nodeSize && (node.isAtom || node.type.name === "columnSection")) {
        editor.chain().focus().setNodeSelection(from).run();
        (editor.view.nodeDOM(from) as HTMLElement | null)?.scrollIntoView({ block: "center", behavior: "smooth" });
      } else {
        editor.chain().focus().setTextSelection({ from, to }).run();
        const dom = editor.view.domAtPos(from).node;
        (dom instanceof HTMLElement ? dom : dom.parentElement)?.scrollIntoView({ block: "center", behavior: "smooth" });
      }
      if (to > from) flashRange(editor, from, to);
    });
  };
  const openSettings = (target: Panel, field?: string) => {
    setPanel(target);
    if (target === "versions" || (target === "main" && versions === null)) void loadVersions();
    if (field) setTimeout(() => {
      const input = document.querySelector<HTMLElement>(`[data-field="${field}"]`);
      input?.closest("details")?.setAttribute("open", "");
      input?.scrollIntoView({ block: "center" }); input?.focus();
    }, 60);
  };
  async function loadVersions() {
    setVersionsLoading(true);
    try {
      const response = await readColumnVersions(row.id);
      setVersions(response.versions ?? []); setVersionsMessage(response.message ?? "");
    } catch { setVersionsMessage("버전 기록을 불러오지 못했습니다."); setVersions([]); }
    finally { setVersionsLoading(false); }
  }
  const restoreVersion = async (item: Version) => {
    if (!editor || !await confirm({ title: "이 버전으로 되돌릴까요?", body: "현재 편집 내용은 다음 자동저장 전까지 되돌리기로 살릴 수 있습니다.", confirmLabel: "되돌리기", tone: "primary" })) return;
    const next = { ...item.data, slug: working.current.slug, status: working.current.status };
    working.current = next; editor.commands.setContent(columnToEditorDoc(next)); setPreview(null); setPhase("dirty");
  };
  const leave = async () => {
    if (working.current !== saved.current) {
      if (!await persist() && !await confirm({ title: "저장되지 않은 내용이 있어요", body: "이동하면 저장하지 못한 내용이 사라집니다. 이동할까요?", confirmLabel: "이동", tone: "primary" })) return;
    }
    navigateTop("/admin/columns");
  };
  const openPreview = async () => {
    const tab = window.open("about:blank", "_blank");
    const ok = await persist();
    const href = `/admin/columns/${row.id}/preview/frame`;
    if (!ok) { tab?.close(); setMessage("저장하지 못해 미리보기를 열 수 없습니다."); return; }
    if (tab) tab.location.href = href; else window.open(href, "_blank");
  };
  const archive = async () => {
    if (!await confirm({ title: "이 칼럼을 삭제할까요?", body: "칼럼 목록과 공개 사이트에서 숨겨집니다. 저장된 글은 지워지지 않습니다.", confirmLabel: "삭제" })) return;
    if (working.current !== saved.current && !await persist()) return;
    await changeColumnStatus(row.id, version.current, "archive");
  };

  const { issues, passed } = useMemo(() => publishIssues(editor, column), [editor, column]);
  const blocking = issues.filter((issue) => issue.level === "block").length;
  const selected = editor ? selectionText(editor) : "";
  const showBubble = !!editor && !editor.state.selection.empty && !!selected.trim() && !(editor.state.selection instanceof NodeSelection);
  const slashText = editor?.state.selection.$from.parent.textContent ?? "";
  // "/" at the start of an empty line opens the card list; what follows
  // filters it (e.g. "/인용"). Anything longer is ordinary text.
  const slashQuery = /^\/(\S{0,8})$/.exec(slashText)?.[1];
  const slashItems = slashQuery === undefined ? [] : cardItems.filter((item) => item.title.includes(slashQuery));
  const isSlash = !!editor && editor.state.selection.empty && editor.state.selection.$from.parent.type.name === "paragraph" && slashItems.length > 0;
  const unavailable = phase === "saving" || phase === "conflict" || imageBusy || !editor;
  const statusText = phase === "saved" ? `저장됨 · ${new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" }).format(new Date(savedAt))}` : phase === "saving" ? "저장 중…" : phase === "conflict" ? "저장 충돌 · 새로고침 필요" : phase === "error" ? "저장 실패" : "저장 전";
  const figureNode = figureEdit !== null && editor ? editor.state.doc.nodeAt(figureEdit) : null;
  const cropNode = figureCrop !== null && editor ? editor.state.doc.nodeAt(figureCrop) : null;
  const linkSuggestions = selected ? [...treatments.filter(t => isTreatmentPageOpen(t.slug) && (selected.includes(t.name) || selected.includes(t.menuName ?? t.name))).map(t => ({ label: t.name, href: t.detailPath })), ...relatedColumns.map(c => ({ label: c.title, href: `/column/${c.slug}` }))] : [];
  const articleStyle = columnArticleStyle(column);

  const emphasisItems: [string, ReactNode, string?][] = [["highlight", <span className="key" key="h">형광펜</span>, "⌘⇧H"], ["bold", <b key="b">굵게</b>, "⌘B"], ["quote", "“따옴표”"], ["accent", <span className={styles.accentSample} key="a">강조색 글자</span>], ["underline", <u key="u">밑줄</u>], ["lead", <span className={styles.leadSample} key="l">명조로 크게</span>]];
  const emphasisMenu = <div className={styles.emphasisMenu} role="menu">
    {emphasisItems.map(([kind, label, shortcut]) => <Tool key={kind} onClick={() => emphasis(kind)}><span>{label}</span>{shortcut ? <kbd>{shortcut}</kbd> : null}</Tool>)}
    <hr /><Tool className={styles.muted} onClick={() => emphasis("clear")}>강조 지우기</Tool>
  </div>;
  const bubbleButtons = (mobile: boolean) => editor ? <>
    <Tool label="굵게" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><b>B</b></Tool>
    <Tool active={emphasisOpen} onClick={() => { setEmphasisOpen(!emphasisOpen); setMoreOpen(false); }}>강조{mobile ? "" : " ▾"}</Tool>
    <Tool onClick={() => setLinkOpen(true)}>링크</Tool>
    <Tool onClick={insertSelectionAsQuote}>{mobile ? "인용" : "“ 인용"}</Tool>
    {!mobile ? <i className={styles.bubbleRule} /> : null}
    <Tool onClick={() => splitSelectedParagraph(editor)}>{mobile ? "분리" : "¶ 문단 분리"}</Tool>
    {!mobile ? <i className={styles.bubbleRule} /> : null}
    <Tool className={styles.bubbleAccent} disabled={!aiAvailable && !imageAiAvailable} onClick={() => openAi()}>{mobile ? "✦ 이미지" : "✦ 이미지 만들기"}</Tool>
    {mobile ? <Tool label="더 보기" onClick={() => { setMoreOpen(!moreOpen); setEmphasisOpen(false); }}>···</Tool>
      : <Tool onClick={() => requestBlockDelete(editor, editor.state.selection.from, editor.state.selection.to, "선택한 글")}>삭제</Tool>}
  </> : null;
  const cardList = (mobile: boolean) => <div className={mobile ? styles.cardSheet : styles.cardMenu} role="menu" aria-label="카드 추가">
    {!mobile ? <small>카드 추가</small> : null}
    {cards?.imageChoice ? <>
      <Tool className={styles.cardItem} onClick={() => chooseCard("upload")}><i>▣</i><span><b>업로드</b></span></Tool>
      <Tool className={styles.cardItem} disabled={!aiAvailable && !imageAiAvailable} onClick={() => chooseCard("ai")}><i>✦</i><span><b>설명 글로 AI 생성</b></span></Tool>
    </> : (isSlash ? slashItems : cardItems).map((item) => <Tool key={item.key} className={styles.cardItem} disabled={item.key === "reference" && !aiAvailable && !imageAiAvailable} onClick={() => chooseCard(item.key)}>
      {!mobile ? <i>{item.icon}</i> : null}<span><b>{item.title}</b>{item.sub ? <small>{mobile && "mobileSub" in item ? item.mobileSub : item.sub}</small> : null}</span>
    </Tool>)}
  </div>;

  const versionRows = versions ?? [];
  return <div className={`${styles.editor} ${columnMyeongjo.variable}`} data-narrow={narrow ? "" : undefined} data-editor-frame={inFrame ? "" : undefined}>
    <header className={styles.top}>
      <button type="button" className={styles.back} onClick={() => void leave()} aria-label="칼럼 목록">← {narrow ? "" : "칼럼 목록"}</button>
      <span className={styles.saveStatus} role="status" data-phase={phase}><i />{narrow && phase === "saved" ? "저장됨" : statusText}</span>
      <span className={styles.spacer} />
      <Tool label="되돌리기" className={styles.iconButton} disabled={!editor?.can().undo()} onClick={() => editor?.chain().focus().undo().run()}>↶</Tool>
      {!narrow ? <Tool label="다시하기" className={styles.iconButton} disabled={!editor?.can().redo()} onClick={() => editor?.chain().focus().redo().run()}>↷</Tool> : null}
      {!narrow ? <span className={styles.segment} role="group" aria-label="화면 폭"><Tool active={viewport === "pc"} onClick={() => switchViewport("pc")}>PC</Tool><Tool active={viewport === "mobile"} onClick={() => switchViewport("mobile")}>모바일</Tool></span> : null}
      {mobileView ? <span className={styles.segment} role="group" aria-label="휴대폰 폭">{DEVICE_WIDTHS.map((width) => <Tool key={width} active={deviceWidth === width} onClick={() => { setDeviceWidth(width); setHandle(null); }}>{width}</Tool>)}</span> : null}
      {!narrow ? <button type="button" className={styles.lineButton} disabled={unavailable} onClick={() => void openPreview()}>미리보기</button> : null}
      <Tool label="칼럼 설정" className={styles.iconButton} active={panel !== null} onClick={() => panel ? setPanel(null) : openSettings("main")}>⚙</Tool>
      <button type="button" className={styles.publish} disabled={unavailable} onClick={() => { setShowPassed(false); setPublishOpen(true); }}>발행</button>
    </header>
    {message ? <div className={styles.notice} role="alert"><span>{message}</span><button type="button" aria-label="닫기" onClick={() => setMessage("")}>×</button></div> : null}
    <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={(e: ChangeEvent<HTMLInputElement>) => { setSelectedImage(e.target.files?.[0] ?? null); e.target.value = ""; }} />
    <input ref={coverInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={(event) => void changeCover(event)} />
    <input ref={figureInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={(event) => void replaceFigure(event)} />

    <div className={styles.canvas} ref={canvasRef} data-viewport={mobileView ? "mobile" : "pc"}>
      <div className={mobileView ? styles.device : styles.fullWidth} ref={deviceRef} style={mobileView ? { width: deviceWidth } : undefined} data-device-width={mobileView ? deviceWidth : undefined}>
        <main className={`${page.page} ${columnMyeongjo.variable} ${styles.pageCanvas}`} style={articleStyle} data-column-detail-page data-column-reader="" data-editor-page>
          <EditorContent editor={editor} />
          <div inert className={styles.ending}>
            <ColumnEnding column={column} content={content} relatedColumns={relatedColumns} relatedTreatments={relatedTreatments} pageUrl={`${SITE_URL}/column/${column.slug}`} />
            <ColumnFooter content={content} legal={getText(content, "column.detail.legal")} />
          </div>
        </main>
      </div>
      <EditorInlineAids editor={editor} host={canvasRef} frame={mobileView ? deviceRef : null} />
      {handle && editor ? <div className={styles.blockHandle} style={{ top: handle.top, left: handle.left }} onMouseEnter={() => { handleHover.current = true; }} onMouseLeave={() => { handleHover.current = false; }}>
        <button type="button" draggable aria-label="끌어서 옮기기" className={styles.grip} onDragStart={startDrag} onDragEnd={() => { endBlockDrag(editor); setHandle(null); handleHover.current = false; }}>⠿</button>
        <Tool label="위로" onClick={() => { moveEditorBlock(editor, handle.pos, -1); setHandle(null); }}>↑</Tool>
        <Tool label="아래로" onClick={() => { moveEditorBlock(editor, handle.pos, 1); setHandle(null); }}>↓</Tool>
        <Tool label="삭제" onClick={() => { const node = editor.state.doc.nodeAt(handle.pos); if (node) requestBlockDelete(editor, handle.pos, handle.pos + node.nodeSize, node.type.name); }}>✕</Tool>
      </div> : null}
    </div>

    {editor && !narrow ? <BubbleMenu editor={editor} pluginKey="column-selection" shouldShow={bubbleShow} options={bubbleOptions} getReferencedVirtualElement={bubbleReference} appendTo={menuHost} className={`${styles.bubble} ${mobileView ? styles.bubbleSide : ""}`}>
      {bubbleButtons(false)}
      {emphasisOpen ? emphasisMenu : null}
    </BubbleMenu> : null}
    {editor && !narrow ? <FloatingMenu editor={editor} pluginKey="column-plus" shouldShow={plusShow} options={plusOptions} appendTo={menuHost} className={styles.plusWrap}>
      {!isSlash ? <button type="button" className={styles.plus} aria-label={cards ? "카드 닫기" : "카드 추가"} aria-expanded={!!cards} onMouseDown={(event) => event.preventDefault()} onClick={() => setCards(cards ? null : { slash: false })}>{cards ? "×" : "+"}</button> : null}
      {cards || isSlash ? cardList(false) : null}
    </FloatingMenu> : null}
    {editor && narrow && showBubble ? <div className={styles.bottomBar}>{bubbleButtons(true)}</div> : null}
    {editor && narrow && !showBubble && editor.state.selection.empty && editor.state.selection.$from.parent.type.name === "paragraph" && !editor.state.selection.$from.parent.content.size ? <button type="button" className={styles.mobilePlus} onMouseDown={(event) => event.preventDefault()} onClick={() => setCards({ slash: false })}>+ 카드</button> : null}
    {narrow && (cards || isSlash) ? <AdminDialog title="카드 추가" onClose={() => setCards(null)}>{cardList(true)}</AdminDialog> : null}
    {narrow && emphasisOpen ? <AdminDialog title="강조" onClose={() => setEmphasisOpen(false)}>{emphasisMenu}</AdminDialog> : null}
    {narrow && moreOpen && editor ? <AdminDialog title="더 보기" onClose={() => setMoreOpen(false)}>
      <div className={styles.cardSheet}><Tool className={styles.cardItem} onClick={() => { setMoreOpen(false); requestBlockDelete(editor, editor.state.selection.from, editor.state.selection.to, "선택한 글"); }}><span><b>삭제</b></span></Tool></div>
    </AdminDialog> : null}

    {splitPrompt && editor ? <div className={styles.splitPrompt} style={{ top: splitPrompt.rect.bottom + 8, left: Math.max(8, Math.min(splitPrompt.rect.left - 20, window.innerWidth - 260)) }} role="dialog" aria-label="문단 나누기">
      <p>여기서 문단을 나눌까요?</p>
      <div><button type="button" className={styles.splitApply} onClick={() => { editor.chain().focus().setTextSelection(splitPrompt.pos).run(); splitSelectedParagraph(editor); setSplitPrompt(null); }}>나누기</button>
        <button type="button" onClick={() => { ignoreParagraphBreak(editor, splitPrompt.text, splitPrompt.index); setSplitPrompt(null); }}>그대로 두기</button></div>
    </div> : null}

    {panel ? <aside className={styles.settings} aria-label="칼럼 설정">
      {panel === "main" ? <>
        <header><h2>칼럼 설정</h2><button type="button" aria-label="닫기" onClick={() => setPanel(null)}>×</button></header>
        <label className={styles.field}><span>주소</span><span className={styles.address}><small>gloryclinic.kr/column/</small>{column.slug}</span></label>
        <label className={styles.field}><span>카테고리</span><select value={column.categorySlug} onChange={e => updateMeta(c => { c.categorySlug = e.target.value as Column["categorySlug"]; })}>{categories.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>
        <label className={styles.field}><span>원장 감수일</span><input type="date" data-field="reviewedAt" value={column.reviewedAt ?? ""} onChange={e => updateMeta(c => { c.reviewedAt = e.target.value; })} /></label>
        <label className={styles.field}><span>대표 영상</span><input data-field="video" value={column.video?.src ?? ""} placeholder="유튜브 링크 · 없으면 표지 사진" onChange={e => updateMeta(c => { if (!e.target.value.trim() && !c.video?.transcript) delete c.video; else c.video = { ...(c.video ?? { transcript: "" }), src: e.target.value }; })} /></label>
        <nav className={styles.rows}>
          <button type="button" onClick={() => setPanel("keys")}><span>핵심 문장</span><small>{keys.length}개 ›</small></button>
          <button type="button" onClick={() => setPanel("seo")}><span>검색 미리보기 (SEO)</span><small>제목·설명 ›</small></button>
          <button type="button" onClick={() => openSettings("versions")}><span>버전 기록</span><small>{versions ? `${versions.length}개 ` : ""}›</small></button>
          <button type="button" className={styles.dangerRow} onClick={() => void archive()}><span>칼럼 삭제</span><small>확인 팝업 후 삭제</small></button>
        </nav>
        <details className={styles.more}>
          <summary>피부 고민 · 요약 · 판단 · 주의사항</summary>
          <fieldset><legend>피부 고민</legend>{concernKeys.map((key, i) => <label key={key} className={styles.check}><input type="checkbox" checked={column.concerns.includes(key)} onChange={e => updateMeta(c => { c.concerns = e.target.checked ? [...c.concerns, key] : c.concerns.filter(x => x !== key); })} />{getConcernItems(content)[i]?.name ?? key}</label>)}</fieldset>
          <label className={styles.field}><span>칼럼 요약</span><textarea data-field="summary" value={column.summary} rows={3} onChange={e => updateMeta(c => { c.summary = e.target.value; })} /></label>
          <label className={styles.field}><span>권하는 경우</span><textarea data-field="judgement.recommend" rows={3} value={column.judgement.recommend.join("\n")} onChange={e => updateMeta(c => { c.judgement.recommend = e.target.value.split("\n"); })} /></label>
          <label className={styles.field}><span>권하지 않는 경우</span><textarea data-field="judgement.notRecommend" rows={3} value={column.judgement.notRecommend.join("\n")} onChange={e => updateMeta(c => { c.judgement.notRecommend = e.target.value.split("\n"); })} /></label>
          <label className={styles.field}><span>주의사항</span><textarea data-field="precautions" rows={3} value={column.precautions.join("\n")} onChange={e => updateMeta(c => { c.precautions = e.target.value.split("\n"); })} /></label>
          <label className={styles.field}><span>작성자 인사</span><textarea data-field="authorGreeting" rows={3} value={column.authorGreeting ?? ""} onChange={e => updateMeta(c => { c.authorGreeting = e.target.value; })} /></label>
        </details>
      </> : <>
        <header><button type="button" className={styles.backRow} onClick={() => { setPanel("main"); setPreview(null); }}>‹ 설정</button><button type="button" aria-label="닫기" onClick={() => { setPanel(null); setPreview(null); }}>×</button></header>
        {panel === "keys" ? <>
          <h2>핵심 문장</h2>
          <p className={styles.panelHint}>최대 3개</p>
          {keys.map(key => <div className={styles.keyRow} key={key}><span>{key}</span><button type="button" aria-label="핵심 문장 빼기" onClick={() => updateMeta(c => { c.key_sentences = confirmedKeySentences(c).filter(s => s !== key); })}>×</button></div>)}
          <div className={styles.panelActions}>
            <button type="button" className={dialogButton("line", true)} disabled={!selected.trim()} onClick={toggleKey}>본문에서 선택한 문장 추가</button>
            <button type="button" className={dialogButton("line", true)} disabled={!aiAvailable} onClick={async () => { const r = await recommendKeySentences(row.id, getColumnSentences(column)); setSuggestedKeys(r.suggestions ?? []); if (r.message) setMessage(r.message); }}>AI 추천</button>
          </div>
          {suggestedKeys.map(s => <div className={styles.keyRow} key={s}><span>{s}</span><button type="button" onClick={() => updateMeta(c => { c.key_sentences = [...new Set([...confirmedKeySentences(c), s])].slice(0, 3); })}>추가</button></div>)}
        </> : null}
        {panel === "seo" ? <>
          <h2>검색 미리보기</h2>
          <div className={styles.serp}><small>gloryclinic.kr › column › {column.slug}</small><b>{column.metaTitle || column.title}</b><p>{column.metaDescription || column.summary}</p></div>
          <label className={styles.field}><span>검색 제목</span><input data-field="metaTitle" value={column.metaTitle ?? ""} placeholder={column.title} onChange={e => updateMeta(c => { c.metaTitle = e.target.value; })} /></label>
          <label className={styles.field}><span>검색 설명</span><textarea data-field="metaDescription" rows={4} value={column.metaDescription || column.summary} readOnly /></label>
          <p className={styles.panelHint}>검색 설명은 저장할 때 핵심 문장을 기준으로 만들어집니다.</p>
          <a className={styles.panelLink} href={`/admin/settings?tab=column&id=${row.id}`} target="_top">SEO 상세 설정 →</a>
        </> : null}
        {panel === "versions" ? <>
          <h2>버전 기록</h2>
          <ol className={styles.versions}>
            <li data-current><span><b>지금</b><small>자동 저장 · {new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" }).format(new Date(savedAt))}</small></span></li>
            {versionsLoading ? <li><span><small>버전 기록을 불러오는 중입니다…</small></span></li> : null}
            {!versionsLoading && !versionRows.length ? <li><span><small>{versionsMessage || "저장된 버전이 아직 없습니다."}</small></span></li> : null}
            {versionRows.map(v => <li key={v.id} data-active={preview?.id === v.id ? "" : undefined}>
              <button type="button" className={styles.versionInfo} onClick={() => setPreview(preview?.id === v.id ? null : v)}><b>{timeLabel(v.created_at)}</b><small>{v.kind === "발행" ? "발행본" : "임시저장"}</small></button>
              <button type="button" className={dialogButton("line", true)} onClick={() => void restoreVersion(v)}>되돌리기</button>
            </li>)}
          </ol>
          {preview ? <div className={styles.diff}>
            <p className={styles.legend}><span><i data-kind="old">초록</i> 그때는 있던 글</span><span><i data-kind="new">붉은색</i> 그 뒤에 추가한 글</span></p>
            {versionDiff(paragraphsOf(preview.data), paragraphsOf(column)).filter(r => r.kind !== "same").map((r, i) => <p key={i} data-kind={r.kind}>{r.text}</p>)}
          </div> : <p className={styles.legend}><span><i data-kind="old">초록</i> 그때는 있던 글</span><span><i data-kind="new">붉은색</i> 그 뒤에 추가한 글</span></p>}
        </> : null}
      </>}
    </aside> : null}

    {publishOpen ? <AdminDialog title="발행할까요?" className={styles.publishDialog} onClose={() => setPublishOpen(false)} actions={<>
      <button type="button" className={dialogButton("line")} onClick={() => setPublishOpen(false)}>계속 쓰기</button>
      <button type="button" className={dialogButton("pri")} disabled={!!blocking || unavailable} onClick={() => { setPublishOpen(false); void persist(true); }}>지금 발행</button>
    </>}>
      <p className={styles.publishLead}>{blocking ? `${blocking}개만 고치면 발행할 수 있어요` : issues.length ? `발행할 수 있어요 · 권장 ${issues.length}개` : "발행할 수 있어요"}</p>
      <ul className={styles.issues}>
        {issues.map((issue, index) => <li key={index} data-level={issue.level}>
          <i aria-hidden="true">{issue.level === "block" ? "!" : "i"}</i>
          <span><b>{issue.level === "warn" ? `권장 · ${issue.title}` : issue.title}</b>{issue.sub ? <small>{issue.sub}</small> : null}{issue.note ? <small className={styles.issueNote}>{issue.note}</small> : null}</span>
          <button type="button" onClick={() => jumpTo(issue)}>{issue.label ?? (issue.action === "jump" ? "위치로" : "입력")} ›</button>
        </li>)}
        {showPassed ? passed.map((item) => <li key={item} data-level="ok"><i aria-hidden="true">✓</i><span><b>{item}</b></span></li>) : null}
      </ul>
      {passed.length ? <button type="button" className={styles.passedToggle} onClick={() => setShowPassed(!showPassed)}>통과한 항목 {passed.length}개는 {showPassed ? "보임 · 숨기기" : "숨김 · 모두 보기"}</button> : null}
    </AdminDialog> : null}

    {deleteRequest ? <ConfirmDialog
      title={`이 ${deleteRequest.label}${josa(deleteRequest.label, "을", "를")} 삭제할까요?`}
      body={<>{deleteRequest.preview.trim() ? `"${deleteRequest.type === "columnFigure" ? `${snippet(deleteRequest.preview, 40)}` : snippet(deleteRequest.preview, 40)}"${josa(snippet(deleteRequest.preview, 40).replace(/…$/, ""), "이", "가")} 본문에서 빠집니다. ` : ""}삭제한 뒤에도 되돌리기로 살릴 수 있습니다.</>}
      onCancel={() => setDeleteRequest(null)}
      onConfirm={() => { editor?.chain().focus().deleteRange({ from: deleteRequest.from, to: deleteRequest.to }).run(); setDeleteRequest(null); setHandle(null); }} /> : null}
    {linkOpen && editor ? <PromptDialog title="링크" label="연결할 주소 (https:// 또는 /로 시작)" initialValue={editor.getAttributes("link").href ?? ""} confirmLabel="적용" onCancel={() => setLinkOpen(false)} onSubmit={applyLink}
      extra={<div className={styles.linkSuggestions}>{linkSuggestions.map((item) => <button type="button" key={item.href} onClick={() => applyLink(item.href)}>{item.label}</button>)}{editor.isActive("link") ? <button type="button" onClick={() => applyLink("")}>링크 빼기</button> : null}</div>} /> : null}
    {videoOpen ? <AdminDialog title="대표 영상" onClose={() => setVideoOpen(false)} actions={<>
      {column.video ? <button type="button" className={dialogButton("del")} onClick={() => { updateMeta(c => { delete c.video; }); setVideoOpen(false); }}>영상 빼기</button> : null}
      <button type="button" className={dialogButton("pri")} onClick={() => setVideoOpen(false)}>완료</button>
    </>}>
      <div className={styles.dialogFields}>
        <label className={styles.field}><span>유튜브 링크</span><input value={column.video?.src ?? ""} placeholder="https://youtube.com/shorts/…" onChange={e => updateMeta(c => { c.video = { ...(c.video ?? { transcript: "" }), src: e.target.value }; })} /></label>
        <label className={styles.field}><span>영상 올리기</span><input type="file" accept="video/*" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; try { const src = await uploadColumnVideoAsset(row.id, file); updateMeta(c => { c.video = { ...(c.video ?? { transcript: "" }), src }; }); } catch (err) { setMessage(String(err)); } }} /></label>
        <label className={styles.field}><span>대본</span><textarea rows={5} value={column.video?.transcript ?? ""} onChange={e => updateMeta(c => { c.video = { ...(c.video ?? { src: "" }), transcript: e.target.value }; })} /></label>
      </div>
    </AdminDialog> : null}
    {figureNode && figureEdit !== null && editor ? <AdminDialog title="그림 편집" size="wide" closeButton onClose={() => setFigureEdit(null)}>
      <ColumnFigureEditor figure={figureNode.attrs.data as ColumnFigureImage} number={1} fieldPath={`doc-${figureEdit}`}
        onChange={(data) => editor.view.dispatch(editor.state.tr.setNodeMarkup(figureEdit, undefined, { ...figureNode.attrs, data }))}
        onMove={(direction) => { moveEditorBlock(editor, figureEdit, direction); setFigureEdit(null); }}
        onDelete={() => { setFigureEdit(null); requestBlockDelete(editor, figureEdit, figureEdit + figureNode.nodeSize, "columnFigure"); }} />
    </AdminDialog> : null}
    {cropNode?.type.name === "columnFigure" && figureCrop !== null ? <ColumnCropDialog key={figureCrop} id={row.id} figure={cropNode.attrs.data as ColumnFigureImage}
      onApply={(data) => applyCrop(figureCrop, cropNode.attrs.data as ColumnFigureImage, data)} onClose={() => setFigureCrop(null)} /> : null}
    {selectedImage ? <ColumnImageDialog file={selectedImage} onClose={() => setSelectedImage(null)} onInsert={details => storeImage(selectedImage, details)} /> : null}
    {ai ? <ColumnAiImagePanel id={row.id} available={aiAvailable} imageAvailable={imageAiAvailable} selectedText={ai.selected} context={ai.context} referenceMode={ai.reference} onClose={() => { aiTarget.current = undefined; setAi(null); }} onInsert={async (image: AiImageCandidate) => storeImage(new File([await (await fetch(image.dataUrl)).blob()], "ai-image.webp", { type: "image/webp" }), { source: image.source, size: "body", caption: "AI 생성 이미지" }, true)} /> : null}
    {confirmElement}
  </div>;
}
