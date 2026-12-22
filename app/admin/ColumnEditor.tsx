"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { BubbleMenu, FloatingMenu } from "@tiptap/react/menus";
import type { JSONContent } from "@tiptap/core";
import { Fragment } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { columnMyeongjo } from "@/app/fonts";
import type { Column, ColumnFigureImage, ColumnImageSection } from "@/content/types";
import type { ColumnRow } from "@/lib/adminColumnStore";
import type { SiteContent } from "@/content/site-content-types";
import type { RelatedColumn } from "@/lib/column-display";
import { categories, treatments } from "@/content/treatments";
import { concernKeys } from "@/lib/column-filters";
import { getConcernItems } from "@/content/site-content-types";
import { assessColumn, fillShortAnswer, koreanDate, numberArticleSections } from "@/lib/adminColumns";
import { confirmedKeySentences, getColumnSentences, normalizedSentence } from "@/lib/columnWebzine";
import { columnToEditorDoc, editorDocToColumn, paragraphBreakSuggestions, sourceToInline, inlineText, safeHref, textNode } from "@/lib/columnEditorDoc";
import { activeBlock, columnExtensions, insertAfterBlock, requestBlockDelete, splitSelectedParagraph, ignoreParagraphBreak, isParagraphBreakIgnored, type DeleteRequest } from "./columnEditorExtensions";
import { saveColumn, uploadColumnImage, readColumnVersions } from "./columnActions";
import { ColumnImageDialog } from "./ColumnImageDialog";
import { ColumnAiImagePanel } from "./ColumnAiImagePanel";
import { recommendEditSuggestions, recommendKeySentences } from "./columnAiActions";
import { reviewAfterApply, whitespaceChanges, type EditReview, type ParagraphSuggestion, type SpacingEdit } from "@/lib/ai/editSuggestions";
import type { AiImageCandidate } from "@/lib/aiColumnImages";
import { uploadColumnVideoAsset } from "@/lib/adminVideoUpload";
import { usePublicationReceipt } from "./PublicationFeedback";
import { cleanTextStyle } from "@/lib/columnTypography";
import styles from "./columnEditorV2.module.css";

type Tab = "settings" | "keys" | "video" | "seo" | "checks";
const tabs: [Tab, string][] = [["settings", "발행 설정"], ["keys", "핵심 문장"], ["video", "영상"], ["seo", "SEO"], ["checks", "발행 전 확인"]];
const blockItems = [
  ["paragraph", "문단"], ["columnSection", "소제목 섹션"], ["photo", "사진 올리기"], ["ai", "AI 이미지"], ["reference", "참고 이미지 다듬기"], ["pullQuote", "풀쿼트"], ["comparisonTable", "비교표"], ["twoCards", "카드 2칸"], ["columnFaq", "FAQ"], ["shortAnswerBox", "짧은 답 박스"], ["summaryBox", "핵심 요약"],
] as const;
const shortcuts = "⌘Z 실행취소 · ⇧⌘Z 다시실행 · ⌘B 굵게 · ⌘I 기울임 · ⌘U 밑줄 · ⌘⇧H 형광펜 · Enter 문단 · ⇧Enter 줄바꿈 · / 블록 메뉴 · ⌥↑↓ 이동 · ⌘⇧↵ 문단 분리";
type Version = { id: string; created_at: string; data: Column; kind: string };

function makeBlock(type: string, selected = ""): JSONContent {
  if (type === "columnSection") return { type, attrs: { meta: { id: `section-${crypto.randomUUID()}`, no: "01", kind: "section" } }, content: [textNode("sectionHeader"), textNode("paragraph")] };
  if (type === "comparisonTable") return { type, attrs: { data: { caption: "", head: ["", ""], rows: [[selected, ""]] } } };
  if (type === "twoCards") return { type, attrs: { data: { items: Array.from({ length: 2 }, () => ({ eyebrow: "", title: "", body: "" })) } } };
  if (type === "columnFaq") return { type, attrs: { data: { q: selected, a: "", needsReview: true } } };
  if (type === "shortAnswerBox") return { type, attrs: { eyebrow: "핵심 답변" }, content: [textNode("shortAnswerTitle"), textNode("paragraph")] };
  if (type === "summaryBox") return { type, content: [textNode("summaryPoint")] };
  return textNode(type, selected);
}

function selectionText(editor: Editor) { return editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, "\n", "\n"); }
function findTextPosition(editor: Editor, query: string) {
  let result: { from: number; to: number } | undefined;
  editor.state.doc.descendants((node, pos) => {
    if (result || !node.isTextblock) return;
    const i = node.textBetween(0, node.content.size, "", "\n").indexOf(query);
    if (i >= 0) result = { from: pos + 1 + i, to: pos + 1 + i + query.length };
  });
  return result;
}
function nearestSectionEnd(editor: Editor) {
  const $from = editor.state.selection.$from;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === "columnSection") return $from.after(d);
  return editor.state.doc.content.size;
}
function mergeParagraph(editor: Editor) {
  const block = activeBlock(editor); if (!block?.node.isTextblock) return;
  if (!["paragraph", "lead", "pullQuote"].includes(block.node.type.name)) return;
  const next = editor.state.doc.nodeAt(block.pos + block.node.nodeSize);
  if (!next?.isTextblock || !["paragraph", "lead", "pullQuote"].includes(next.type.name)) return;
  const boundary = block.pos + block.node.nodeSize;
  const { state } = editor;
  const separator = block.node.textContent && next.textContent && !/\s$/.test(block.node.textContent) && !/^\s/.test(next.textContent) ? Fragment.from(state.schema.text(" ")) : Fragment.empty;
  const merged = block.node.type.create({ ...block.node.attrs, raw: "" }, block.node.content.append(separator).append(next.content));
  const tr = state.tr.replaceWith(block.pos, boundary + next.nodeSize, merged);
  tr.setSelection(TextSelection.create(tr.doc, block.pos + 1 + block.node.content.size));
  editor.view.dispatch(tr.scrollIntoView());
}

function Tool({ children, onClick, active, disabled, title }: { children: React.ReactNode; onClick: () => void; active?: boolean; disabled?: boolean; title?: string }) {
  return <button type="button" title={title} disabled={disabled} aria-pressed={active} onMouseDown={e => e.preventDefault()} onClick={onClick}>{children}</button>;
}

export function ColumnEditor({ row, initialColumn, content, relatedColumns, aiAvailable = false, imageAiAvailable = false }: { row: ColumnRow; initialColumn: Column; content: SiteContent; relatedColumns: RelatedColumn[]; aiAvailable?: boolean; imageAiAvailable?: boolean }) {
  const router = useRouter();
  const receipt = usePublicationReceipt();
  const [column, setColumn] = useState(() => initialColumn.editorDoc ? initialColumn : { ...initialColumn, shortAnswer: fillShortAnswer(initialColumn, { title: !initialColumn.shortAnswer?.title.trim(), body: !initialColumn.shortAnswer?.body.some(p => p.trim()) }) });
  const working = useRef(column);
  const saved = useRef(column);
  const version = useRef(row.updated_at);
  const busy = useRef(false), conflict = useRef(false);
  const [phase, setPhase] = useState<"saved" | "dirty" | "saving" | "error" | "conflict">("saved");
  const [message, setMessage] = useState("");
  const [savedAt, setSavedAt] = useState(row.updated_at);
  const [tab, setTab] = useState<Tab>("checks");
  const [viewport, setViewport] = useState<"pc" | "mobile">("pc");
  const [mobileWidth, setMobileWidth] = useState(390);
  const [menu, setMenu] = useState<"blocks" | "emphasis" | "more" | "links" | "shortcuts" | null>(null);
  const [emphasisOrigin, setEmphasisOrigin] = useState<"toolbar" | "bubble">("toolbar");
  const [deleteRequest, setDeleteRequest] = useState<DeleteRequest | null>(null);
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [compare, setCompare] = useState<Version | null>(null);
  const [published, setPublished] = useState<Column | null>(null);
  const [ignored, setIgnored] = useState<Set<string>>(new Set());
  const [ai, setAi] = useState<{ selected: string; context: string; reference: boolean; target: number } | null>(null);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [suggestedKeys, setSuggestedKeys] = useState<string[]>([]);
  const [aiReview, setAiReview] = useState<EditReview | null>(null);
  const [aiReviewBusy, setAiReviewBusy] = useState(false);
  const [, rerender] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const imageTarget = useRef<number | undefined>(undefined);
  const aiTarget = useRef<number | undefined>(undefined);

  const editDoc = useCallback((doc: JSONContent) => {
    if (conflict.current) return;
    const next = editorDocToColumn(doc, working.current);
    next.sections = numberArticleSections(next.sections);
    next.editorDoc = doc;
    next.key_sentences = confirmedKeySentences(next);
    working.current = next; setColumn(next);
    if (!busy.current) setPhase("dirty");
  }, []);
  const editorRef = useRef<Editor | null>(null);
  const editor = useEditor({
    extensions: columnExtensions(), content: columnToEditorDoc(working.current), immediatelyRender: false, shouldRerenderOnTransaction: false,
    editorProps: { attributes: { class: styles.prosemirror, spellcheck: "false", "aria-label": "칼럼 본문 편집기" },
      handleKeyDown(_view, event) {
        if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key === "Enter") { event.preventDefault(); return splitSelectedParagraph(editorRef.current!); }
        if ((event.metaKey || event.ctrlKey) && event.key === "/") { event.preventDefault(); setMenu("shortcuts"); return true; }
        return false;
      },
    },
    onUpdate: ({ editor }) => { editDoc(editor.getJSON()); rerender(n => n + 1); },
    onSelectionUpdate: () => rerender(n => n + 1),
    onTransaction: ({ transaction }) => { if (transaction.docChanged) { if (imageTarget.current !== undefined) imageTarget.current = transaction.mapping.map(imageTarget.current, 1); if (aiTarget.current !== undefined) aiTarget.current = transaction.mapping.map(aiTarget.current, 1); } rerender(n => n + 1); },
  }, [row.id]);
  useEffect(() => { editorRef.current = editor; }, [editor]);
  useEffect(() => {
    if (!editor) return;
    const frame = requestAnimationFrame(() => {
      if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta("column-selection", "updatePosition").setMeta("column-slash", "updatePosition"));
    });
    return () => cancelAnimationFrame(frame);
  }, [editor, viewport, mobileWidth, menu]);
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const handler = (event: Event) => setDeleteRequest((event as CustomEvent<DeleteRequest>).detail);
    dom.addEventListener("column-editor-delete", handler);
    return () => dom.removeEventListener("column-editor-delete", handler);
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
    busy.current = true; setPhase("saving"); setMessage("");
    try {
      const result = await saveColumn(row.id, version.current, snapshot, publish);
      if (!result.ok) { conflict.current = !!result.conflict; setPhase(result.conflict ? "conflict" : "error"); setMessage(result.message); return false; }
      version.current = result.version; saved.current = snapshot; setSavedAt(result.version);
      setPhase(working.current === snapshot ? "saved" : "dirty");
      if (result.publishedUrl) { receipt?.({ id: row.id, href: result.publishedUrl }); router.push("/admin/columns"); }
      return true;
    } catch { setPhase("error"); setMessage("저장하지 못했습니다. 다시 시도해 주세요."); return false; }
    finally { busy.current = false; }
  }, [row.id, receipt, router]);
  useEffect(() => {
    if (phase !== "dirty") return;
    const timer = setTimeout(() => void persist(), 1800);
    return () => clearTimeout(timer);
  }, [column, phase, persist]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (working.current !== saved.current) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, []);
  const assessment = useMemo(() => assessColumn(column, koreanDate()), [column]);
  const splitSuggestions = useMemo(() => column.sections.flatMap(s => s.kind === "image" ? [] : s.body.flatMap(raw => { const p = inlineText(sourceToInline(raw)); return paragraphBreakSuggestions(p).map(i => ({ key: `${s.id}:${p}:${i}`, before: p.slice(0, i), after: p.slice(i), text: p, index: i })); })), [column]);
  const visibleSplits = splitSuggestions.filter(s => !ignored.has(s.key) && (!editor || !isParagraphBreakIgnored(editor, s.text, s.index)));
  const checkCount = (aiReview?.suggestions.breaks.length ?? 0) + (aiReview?.suggestions.spacing.length ?? 0) + assessment.warnings.length + assessment.spacingSuggestions.filter(s => !ignored.has(s.path + s.before)).length + assessment.bracketWarnings.length + assessment.imageIssues.length + assessment.sourceIssues.length + visibleSplits.length + assessment.checks.filter(c => !c.ok).length;
  const openAi = (reference = false) => {
    if (!editor || (!aiAvailable && !imageAiAvailable)) return;
    const block = activeBlock(editor);
    const selected = selectionText(editor);
    const context = block ? editor.state.doc.textBetween(Math.max(0, block.pos - 1500), Math.min(editor.state.doc.content.size, block.pos + block.node.nodeSize + 1500), "\n") : selected;
    const target = block ? block.pos + block.node.nodeSize : editor.state.doc.content.size;
    aiTarget.current = target;
    setAi({ selected, context, reference, target }); setMenu(null);
  };
  const addBlock = (type: string, slash = false) => {
    if (!editor) return;
    if (slash) {
      const $pos = editor.state.selection.$from, start = $pos.start();
      editor.chain().deleteRange({ from: start, to: $pos.end() }).run();
    }
    if (type === "ai" || type === "reference") { openAi(type === "reference"); return; }
    if (type === "shortAnswerBox" || type === "summaryBox") {
      let position = 0, exists = false;
      editor.state.doc.forEach((node, offset) => { if (node.type.name === type) exists = true; if (node.type.name === "columnTitle" || (type === "summaryBox" && node.type.name === "shortAnswerBox")) position = offset + node.nodeSize; });
      if (!exists) editor.chain().focus().insertContentAt(position, makeBlock(type)).run();
      else setMessage("이미 있는 블록을 편집해 주세요.");
      setMenu(null); return;
    }
    if (type === "photo") {
      const block = activeBlock(editor); imageTarget.current = block ? block.pos + block.node.nodeSize : undefined; fileInput.current?.click();
    } else if (type === "columnSection" || type === "columnFaq") insertAfterBlock(editor, makeBlock(type), nearestSectionEnd(editor));
    else insertAfterBlock(editor, makeBlock(type));
    setMenu(null);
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
  const toggleKey = () => {
    if (!editor) return;
    const selected = normalizedSentence(selectionText(editor)), all = getColumnSentences(column);
    const matches = all.filter(s => normalizedSentence(s).includes(selected) || selected.includes(normalizedSentence(s))).slice(0, 3);
    if (!selected || !matches.length) { setMessage("핵심 문장 전체 또는 문장 안의 글자를 선택하세요."); return; }
    updateMeta(next => {
      const keys = confirmedKeySentences(next), exists = matches.every(s => keys.includes(s));
      const updated = exists ? keys.filter(s => !matches.includes(s)) : [...new Set([...keys, ...matches])];
      if (updated.length <= 3) next.key_sentences = updated; else setMessage("핵심 문장은 최대 3개까지 지정할 수 있습니다.");
    });
  };
  const insertSelectionAs = (type: string) => {
    if (!editor) return;
    const selected = selectionText(editor);
    if (type === "columnFaq") insertAfterBlock(editor, makeBlock(type, selected), nearestSectionEnd(editor));
    else if (type === "comparisonTable") {
      if (selected) editor.chain().focus().deleteSelection().run();
      insertAfterBlock(editor, makeBlock(type, selected));
    } else {
      if (selected) splitSelectedParagraph(editor);
      editor.chain().focus().setNode(type).run();
    }
    setMenu(null);
  };
  const editLink = () => {
    if (!editor) return;
    const value = window.prompt("연결할 링크 (https:// 또는 /로 시작)", editor.getAttributes("link").href ?? "");
    if (value === null) return;
    if (!value.trim()) editor.chain().focus().unsetLink().run();
    else if (safeHref(value)) editor.chain().focus().setLink({ href: value }).run();
    else setMessage("안전한 웹 주소를 입력하세요.");
  };
  const focusCheck = (path: string, query: string) => {
    if (!editor) return;
    const pos = findTextPosition(editor, query);
    if (pos && !path.startsWith("meta")) { editor.chain().focus().setTextSelection(pos).scrollIntoView().run(); return; }
    if (path.startsWith("meta")) setTab("seo");
    else if (!path.startsWith("sections") && !path.startsWith("faqs") && !path.startsWith("shortAnswer")) setTab("settings");
    requestAnimationFrame(() => {
      const fields = Array.from(rootRef.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input,textarea") ?? []);
      const field = fields.find(f => f.dataset.field === path || (query && typeof f.value === "string" && f.value.includes(query)));
      if (field) { field.scrollIntoView({ block: "center" }); field.focus(); const start = field.value.indexOf(query); if (start >= 0) field.setSelectionRange(start, start + query.length); }
      else setMessage("해당 필드를 발행 전 확인 목록에서 확인해 주세요.");
    });
  };
  const applySpacing = (before: string, after: string) => {
    if (!editor) return;
    const pos = findTextPosition(editor, before);
    if (pos) editor.chain().focus().insertContentAt(pos, after).run();
    else {
      let changed = false;
      const replace = (value: unknown): unknown => {
        if (!changed && typeof value === "string" && value.includes(before)) { changed = true; return value.replace(before, after); }
        if (Array.isArray(value)) return value.map(replace);
        if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, field]) => [key, replace(field)]));
        return value;
      };
      editor.state.doc.descendants((node, pos) => { if (changed || !node.attrs.data) return; const data = replace(node.attrs.data); if (changed) editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, data })); });
      if (!changed) setMessage("해당 문구가 본문에 없습니다. 해당 필드에서 직접 확인해 주세요.");
    }
  };
  function editableParagraphs() {
    const paragraphs: { pos: number; text: string }[] = [];
    editor?.state.doc.descendants((node, pos) => {
      if (["paragraph", "lead", "pullQuote"].includes(node.type.name) && node.isTextblock) paragraphs.push({ pos: pos + 1, text: node.textBetween(0, node.content.size, "", "\n") });
    });
    return paragraphs;
  }
  async function requestAiReview() {
    if (!editor || !aiAvailable || aiReviewBusy) return;
    const paragraphs = editableParagraphs().map(item => item.text);
    setAiReviewBusy(true); setMessage(""); setAiReview(null);
    try {
      const result = await recommendEditSuggestions(row.id, paragraphs);
      if (result.suggestions) {
        // Existing deterministic suggestions remain available above the AI results.
        const extra = { breaks: result.suggestions.breaks.filter(item => !paragraphBreakSuggestions(paragraphs[item.paragraph]).includes(item.offset)), spacing: result.suggestions.spacing.filter(item => !assessment.spacingSuggestions.some(rule => rule.before === paragraphs[item.paragraph].slice(item.start, item.end) && rule.after === item.replacement)) };
        setAiReview({ paragraphs, suggestions: extra });
      }
      if (result.message) setMessage(result.message);
    } catch { setMessage("AI 문단·교정 제안을 가져오지 못했습니다."); }
    finally { setAiReviewBusy(false); }
  }
  function applyAiReview(item: ParagraphSuggestion | SpacingEdit) {
    if (!editor || !aiReview) return;
    const paragraphs = editableParagraphs();
    const original = aiReview.paragraphs[item.paragraph];
    const current = paragraphs[item.paragraph];
    if (!current || current.text !== original) { setMessage("본문이 변경되었습니다. AI 제안을 다시 확인해 주세요."); return; }
    if ("offset" in item) {
      editor.chain().focus().setTextSelection(current.pos + item.offset).run();
      if (!splitSelectedParagraph(editor)) { setMessage("문단을 나눌 위치를 다시 확인해 주세요."); return; }
    } else {
      const edits = whitespaceChanges(original.slice(item.start, item.end), item.replacement);
      if (!edits?.length) return;
      const transaction = editor.state.tr;
      for (const edit of edits) transaction.insertText(edit.text, current.pos + item.start + edit.from, current.pos + item.start + edit.to);
      editor.view.dispatch(transaction.scrollIntoView());
    }
    const updated = reviewAfterApply(aiReview, item);
    const actual = editableParagraphs().map(paragraph => paragraph.text);
    setAiReview(JSON.stringify(actual) === JSON.stringify(updated.paragraphs) ? updated : null);
  }
  function ignoreAiReview(item: ParagraphSuggestion | SpacingEdit) {
    setAiReview(current => current ? { ...current, suggestions: { breaks: current.suggestions.breaks.filter(value => value !== item), spacing: current.suggestions.spacing.filter(value => value !== item) } } : null);
  }
  async function showVersions() {
    setVersions([]); setCompare(null); setVersionsLoading(true);
    try {
      const response = await readColumnVersions(row.id);
      setVersions(response.versions ?? []); setPublished(response.published ?? null); if (response.message) setMessage(response.message);
    } catch { setMessage("버전 기록을 불러오지 못했습니다."); }
    finally { setVersionsLoading(false); }
  }
  const restoreVersion = (item: Version) => {
    if (!editor || !window.confirm("이 버전으로 되돌릴까요? 현재 편집 내용은 다음 자동저장 전까지 되돌릴 수 있습니다.")) return;
    const next = { ...item.data, slug: working.current.slug, status: working.current.status };
    working.current = next; editor.commands.setContent(columnToEditorDoc(next)); setVersions(null); setCompare(null); setPhase("dirty");
  };

  const selected = editor ? selectionText(editor) : "";
  const block = editor ? activeBlock(editor) : null;
  const typography = block?.node.attrs.typography ?? {};
  const setStyle = (patch: Record<string, unknown>) => { if (editor && block?.node.isTextblock) editor.chain().focus().updateAttributes(block.node.type.name, { typography: cleanTextStyle({ ...typography, ...patch }) ?? null }).run(); };
  const slashText = editor?.state.selection.$from.parent.textContent ?? "";
  const isSlash = !!editor && /^\/[^\n]*$/.test(slashText) && editor.state.selection.empty;
  const availableBlocks = blockItems.filter(([, label]) => !isSlash || label.toLowerCase().includes(slashText.slice(1).trim().toLowerCase()));
  const unavailable = phase === "saving" || phase === "conflict" || imageBusy || !editor;
  const formatting = (origin: "toolbar" | "bubble") => editor ? <><select aria-label="문단 스타일" value={["lead", "heading"].includes(block?.node.type.name ?? "") ? block!.node.type.name : "paragraph"} onChange={e => editor.chain().focus().setNode(e.target.value).run()}><option value="paragraph">본문</option><option value="lead">리드문</option><option value="heading">소제목</option></select><Tool active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><b>B</b></Tool><Tool active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><i>I</i></Tool><Tool active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></Tool><Tool onClick={() => { setEmphasisOrigin(origin); setMenu(menu === "emphasis" && emphasisOrigin === origin ? null : "emphasis"); }}>강조 ▾</Tool><Tool onClick={editLink}>링크</Tool></> : null;
  const emphasis = editor && menu === "emphasis" ? <div className={styles.popover}>
    <Tool onClick={() => { editor.chain().focus().toggleHighlight().run(); setMenu(null); }}>형광펜</Tool>
    <Tool onClick={() => { editor.chain().focus().toggleBold().run(); setMenu(null); }}>굵게</Tool>
    <Tool onClick={() => { const { from, to } = editor.state.selection; if (from < to) { const tr = editor.state.tr.insertText("”", to).insertText("“", from); editor.view.dispatch(tr); } setMenu(null); }}>따옴표로 감싸기</Tool>
    <Tool onClick={() => { editor.chain().focus().toggleMark("accent").run(); setMenu(null); }}>강조색 글자</Tool>
    <Tool onClick={() => { editor.chain().focus().toggleUnderline().run(); setMenu(null); }}>밑줄 강조</Tool>
    <Tool onClick={() => { editor.chain().focus().toggleMark("leadEmphasis").run(); setMenu(null); }}>명조로 크게</Tool>
    <Tool onClick={() => { editor.chain().focus().unsetAllMarks().run(); setMenu(null); }}>강조 지우기</Tool>
  </div> : null;
  const suggestions = selected ? [...treatments.filter(t => selected.includes(t.name) || selected.includes(t.menuName ?? t.name)).map(t => ({ label: t.name, href: t.detailPath })), ...relatedColumns.map(c => ({ label: c.title, href: `/column/${c.slug}` }))] : [];
  const blockMenu = <div className={styles.blockMenu}>{availableBlocks.map(([type, label]) => <Tool key={type} disabled={(type === "ai" || type === "reference") && !aiAvailable && !imageAiAvailable} onClick={() => addBlock(type, isSlash)}>{label}</Tool>)}{!aiAvailable ? <small>API 키 연결 후 사용 가능</small> : null}</div>;
  const plainBody = column.sections.flatMap(s => s.kind === "image" ? [] : s.body).join("\n");

  return <div ref={rootRef} className={`${styles.editor} ${columnMyeongjo.variable}`}>
    <header className={styles.top}>
      <Link href="/admin/columns" onClick={e => { if (working.current !== saved.current && !window.confirm("저장되지 않은 내용이 있습니다. 이동할까요?")) e.preventDefault(); }}>← 칼럼 목록</Link>
      <span className={styles.saveStatus} role="status">{phase === "saved" ? `● 자동 저장됨 · ${new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" }).format(new Date(savedAt))}` : phase === "saving" ? "저장 중…" : phase === "conflict" ? "저장 충돌 · 새로고침 필요" : "저장되지 않음"}</span>
      <div className={styles.buttons}><Tool title="실행 취소" disabled={!editor?.can().undo()} onClick={() => editor?.chain().focus().undo().run()}>↶ 실행취소</Tool><Tool title="다시 실행" disabled={!editor?.can().redo()} onClick={() => editor?.chain().focus().redo().run()}>↷ 다시실행</Tool><Tool onClick={() => void showVersions()}>버전 기록</Tool></div>
      <div className={styles.buttons}><Tool active={viewport === "pc"} onClick={() => setViewport("pc")}>PC</Tool><Tool active={viewport === "mobile"} onClick={() => setViewport("mobile")}>모바일</Tool>{viewport === "mobile" ? <select aria-label="모바일 폭" value={mobileWidth} onChange={e => setMobileWidth(Number(e.target.value))}>{[390,430,768].map(n => <option key={n} value={n}>{n}px</option>)}</select> : null}</div>
      <div className={styles.buttons}><Tool disabled={unavailable} onClick={async () => { if (await persist()) router.push(`/admin/columns/${row.id}/preview`); }}>미리보기</Tool><Tool disabled={unavailable} onClick={() => void persist()}>임시저장</Tool><button type="button" className={styles.primary} disabled={unavailable} onClick={() => { if (column.draftOrigin && assessment.placeholderPath) { setTab("checks"); setMessage("[원장 확인]을 먼저 확인해 주세요."); return; } if (window.confirm(`발행 전 확인 ${checkCount}건입니다. 발행할까요?`)) void persist(true); }}>발행하기</button></div>
    </header>
    <div className={styles.toolbar} role="toolbar" aria-label="웹진 편집 도구">{formatting("toolbar")}
      <Tool onClick={() => editor?.chain().focus().toggleBulletList().run()}>• 목록</Tool><Tool onClick={() => editor?.chain().focus().toggleOrderedList().run()}>1. 목록</Tool><Tool onClick={() => insertSelectionAs("pullQuote")}>❝ 인용</Tool>
      <Tool onClick={() => editor && splitSelectedParagraph(editor)}>¶ 문단 분리</Tool><Tool onClick={() => editor && mergeParagraph(editor)}>문단 합치기</Tool>
      <select aria-label="글꼴" value={typography.font ?? ""} onChange={e => setStyle({ font: e.target.value || undefined })}><option value="">글꼴</option><option value="sans">고딕</option><option value="serif">명조</option></select>
      <select aria-label="크기" value={typography.size ?? ""} onChange={e => setStyle({ size: Number(e.target.value) || undefined })}><option value="">크기</option>{[14,17,20,24,28,32,40].map(n => <option key={n} value={n}>{n}px</option>)}</select>
      <select aria-label="정렬" value={typography.align ?? ""} onChange={e => setStyle({ align: e.target.value || undefined })}><option value="">정렬</option>{[["left","왼쪽"],["center","가운데"],["right","오른쪽"],["justify","양쪽"]].map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select>
      <select aria-label="자간" value={typography.letterSpacing ?? ""} onChange={e => setStyle({letterSpacing:e.target.value === "" ? undefined : Number(e.target.value)})}><option value="">자간</option>{[-.05,-.03,-.01,0,.03,.05].map(n => <option key={n} value={n}>{n}em</option>)}</select><select aria-label="줄간격" value={typography.lineHeight ?? ""} onChange={e => setStyle({lineHeight:Number(e.target.value)||undefined})}><option value="">줄간격</option>{[1.4,1.6,1.8,1.9,2.1,2.4].map(n => <option key={n} value={n}>{n}</option>)}</select>
      <Tool active={typography.fitLine} onClick={() => setStyle({ fitLine: !typography.fitLine })}>한 줄 맞춤</Tool>
      <Tool onClick={() => setMenu(menu === "blocks" ? null : "blocks")}>+ 블록</Tool><Tool disabled={!aiAvailable && !imageAiAvailable} onClick={() => openAi()}>✦ AI 이미지</Tool><Tool disabled={!aiAvailable && !imageAiAvailable} onClick={() => openAi(true)}>✦ 참고 이미지 다듬기</Tool><Tool onClick={() => setMenu("shortcuts")}>⌘/ 단축키</Tool>
      {!aiAvailable ? <small>API 키 연결 후 사용 가능</small> : null}{emphasisOrigin === "toolbar" ? emphasis : null}{menu === "blocks" ? blockMenu : null}
    </div>
    {message ? <div className={styles.notice} role="alert">{message}<button type="button" onClick={() => setMessage("")}>×</button></div> : null}
    <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={(e: ChangeEvent<HTMLInputElement>) => { setSelectedImage(e.target.files?.[0] ?? null); e.target.value = ""; }} />
    {selectedImage ? <ColumnImageDialog file={selectedImage} onClose={() => setSelectedImage(null)} onInsert={details => storeImage(selectedImage, details)} /> : null}
    <div className={styles.workspace}>
      <div className={styles.canvas}><div className={viewport === "mobile" ? styles.phone : styles.paper} style={viewport === "mobile" ? { width: mobileWidth + 16 } : undefined}>
        <div className={styles.documentLabel}>GLORY CLINIC · 원장 칼럼</div>
        <EditorContent editor={editor} />
        {editor ? <>
          <BubbleMenu editor={editor} pluginKey="column-selection" shouldShow={({ editor, state }) => !state.selection.empty && editor.isEditable && !!selectionText(editor).trim()} options={{ placement: "top", offset: 8 }} className={styles.bubble}>
            {formatting("bubble")}<Tool onClick={toggleKey}>★ 핵심 문장</Tool>{/[.!?。！？][\s\S]+[.!?。！？]/.test(selected) ? <Tool onClick={() => splitSelectedParagraph(editor)}>¶ 문단 분리</Tool> : null}<Tool disabled={!aiAvailable && !imageAiAvailable} onClick={() => openAi()}>✦ 이미지 만들기</Tool><Tool onClick={() => setMenu(menu === "more" ? null : "more")}>⋯ 더보기</Tool>
            {menu === "more" ? <div className={styles.popover}><Tool onClick={() => splitSelectedParagraph(editor)}>문단 분리</Tool><Tool onClick={() => mergeParagraph(editor)}>문단 합치기</Tool><Tool onClick={() => insertSelectionAs("pullQuote")}>풀쿼트로 빼기</Tool><Tool onClick={() => insertSelectionAs("heading")}>소제목으로</Tool><Tool onClick={() => insertSelectionAs("columnFaq")}>FAQ로 보내기</Tool><Tool onClick={() => insertSelectionAs("comparisonTable")}>표로 만들기</Tool><Tool onClick={() => setMenu("links")}>관련 시술·칼럼 링크</Tool><Tool onClick={() => { setTab("checks"); setMenu(null); }}>띄어쓰기 교정 제안</Tool><Tool onClick={() => { requestBlockDelete(editor, editor.state.selection.from, editor.state.selection.to, "선택한 내용"); setMenu(null); }}>선택한 내용 삭제…</Tool></div> : null}
            {menu === "links" ? <div className={styles.popover}>{suggestions.map(item => <Tool key={item.href} onClick={() => { editor.chain().focus().setLink({ href: item.href }).run(); setMenu(null); }}>{item.label}</Tool>)}<Tool onClick={editLink}>직접 입력</Tool></div> : null}{emphasisOrigin === "bubble" ? emphasis : null}
          </BubbleMenu>
          <FloatingMenu editor={editor} pluginKey="column-slash" shouldShow={({ state }) => state.selection.empty && /^\/[^\n]*$/.test(state.selection.$from.parent.textContent)} options={{ placement: "bottom-start" }}>{blockMenu}</FloatingMenu>
        </> : null}
      </div></div>
      <aside className={styles.sidebar}>
        <div className={styles.tabs} role="tablist">{tabs.map(([key,label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}{key === "checks" && checkCount ? <b>{checkCount}</b> : null}</button>)}</div>
        {ai ? <ColumnAiImagePanel id={row.id} available={aiAvailable} imageAvailable={imageAiAvailable} selectedText={ai.selected} context={ai.context} referenceMode={ai.reference} onClose={() => { aiTarget.current = undefined; setAi(null); }} onInsert={async (image: AiImageCandidate) => storeImage(new File([await (await fetch(image.dataUrl)).blob()], "ai-image.webp", { type: "image/webp" }), { source: image.source, size: "body", caption: "AI 생성 이미지" }, true)} /> : null}
        {tab === "settings" ? <div className={styles.panel}><h3>발행 설정</h3><label>카테고리<select value={column.categorySlug} onChange={e => updateMeta(c => { c.categorySlug = e.target.value as Column["categorySlug"]; })}>{categories.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label><h4>피부 고민</h4>{concernKeys.map((key,i) => <label key={key} className={styles.check}><input type="checkbox" checked={column.concerns.includes(key)} onChange={e => updateMeta(c => { c.concerns = e.target.checked ? [...c.concerns,key] : c.concerns.filter(x => x !== key); })} />{getConcernItems(content)[i]?.name ?? key}</label>)}<label>칼럼 요약<textarea data-field="summary" value={column.summary} rows={3} onChange={e => updateMeta(c => { c.summary = e.target.value; })}/></label><label>권하는 경우<textarea data-field="judgement.recommend" rows={3} value={column.judgement.recommend.join("\n")} onChange={e => updateMeta(c => { c.judgement.recommend = e.target.value.split("\n"); })}/></label><label>권하지 않는 경우<textarea data-field="judgement.notRecommend" rows={3} value={column.judgement.notRecommend.join("\n")} onChange={e => updateMeta(c => { c.judgement.notRecommend = e.target.value.split("\n"); })}/></label><label>주의사항<textarea data-field="precautions" rows={3} value={column.precautions.join("\n")} onChange={e => updateMeta(c => { c.precautions = e.target.value.split("\n"); })}/></label><label>감수일<input type="date" value={column.reviewedAt ?? ""} onChange={e => updateMeta(c => { c.reviewedAt = e.target.value; })} /></label><label>요약<textarea rows={4} value={column.summary} onChange={e => updateMeta(c => { c.summary = e.target.value; })} /></label><label>작성자 인사<textarea value={column.authorGreeting ?? ""} onChange={e => updateMeta(c => { c.authorGreeting = e.target.value; })} /></label><label>권하는 경우<textarea value={column.judgement.recommend.join("\n")} onChange={e => updateMeta(c => { c.judgement.recommend = e.target.value.split("\n"); })} /></label><label>권하지 않는 경우<textarea value={column.judgement.notRecommend.join("\n")} onChange={e => updateMeta(c => { c.judgement.notRecommend = e.target.value.split("\n"); })} /></label><label>주의사항<textarea value={column.precautions.join("\n")} onChange={e => updateMeta(c => { c.precautions = e.target.value.split("\n"); })} /></label></div> : null}
        {tab === "keys" ? <div className={styles.panel}><h3>핵심 문장 (최대 3개)</h3>{confirmedKeySentences(column).map(key => <div className={styles.checkRow} key={key}>{key}<Tool onClick={() => updateMeta(c => { c.key_sentences = confirmedKeySentences(c).filter(s => s !== key); })}>×</Tool></div>)}<Tool disabled={!aiAvailable} onClick={async () => { const r = await recommendKeySentences(row.id, getColumnSentences(column)); setSuggestedKeys(r.suggestions ?? []); if (r.message) setMessage(r.message); }}>AI 추천</Tool>{!aiAvailable ? <small>API 키 연결 후 사용 가능</small> : null}{suggestedKeys.map(s => <div className={styles.checkRow} key={s}>{s}<Tool onClick={() => updateMeta(c => { c.key_sentences = [...new Set([...confirmedKeySentences(c), s])].slice(0, 3); })}>추가</Tool></div>)}</div> : null}
        {tab === "video" ? <div className={styles.panel}><h3>원장 답변 영상</h3><label>영상 URL<input value={column.video?.src ?? ""} onChange={e => updateMeta(c => { c.video = { ...(c.video ?? { transcript: "" }), src: e.target.value }; })} /></label><label>영상 올리기<input type="file" accept="video/*" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; try { const src = await uploadColumnVideoAsset(row.id, file); updateMeta(c => { c.video = { ...(c.video ?? { transcript: "" }), src }; }); } catch (err) { setMessage(String(err)); } }} /></label><label>대본<textarea rows={5} value={column.video?.transcript ?? ""} onChange={e => updateMeta(c => { c.video = { ...(c.video ?? { src: "" }), transcript: e.target.value }; })} /></label><Tool onClick={() => updateMeta(c => { delete c.video; })}>영상 제거</Tool></div> : null}
        {tab === "seo" ? <div className={styles.panel}><h3>검색 최적화</h3><p>검색 설명은 저장 시 핵심 문장을 기준으로 생성됩니다.</p><label>검색 제목<input data-field="metaTitle" value={column.metaTitle ?? ""} onChange={e => updateMeta(c => { c.metaTitle = e.target.value; })}/></label><label>검색 설명<textarea data-field="metaDescription" value={column.metaDescription || column.summary} readOnly /></label><Link href={`/admin/settings?tab=column&id=${row.id}`}>SEO 상세 설정 →</Link></div> : null}
        {tab === "checks" ? <div className={styles.panel}><h3>발행 전 확인 <b>{checkCount}</b></h3>
          <Tool disabled={!aiAvailable || aiReviewBusy} onClick={() => void requestAiReview()}>{aiReviewBusy ? "AI 문단·교정 확인 중…" : "AI 문단·띄어쓰기 제안"}</Tool>{!aiAvailable ? <small>API 키 연결 후 사용 가능</small> : null}
          {aiReview && <section><h4>AI 제안</h4>{!aiReview.suggestions.breaks.length && !aiReview.suggestions.spacing.length ? <p>추가 제안이 없습니다.</p> : null}
          {aiReview.suggestions.breaks.map(item => <div className={styles.checkRow} key={`ai-break-${item.paragraph}-${item.offset}`}><span>문단 나누기 · {aiReview.paragraphs[item.paragraph].slice(item.offset, item.offset+45)}…</span><Tool onClick={() => applyAiReview(item)}>적용</Tool><Tool onClick={() => ignoreAiReview(item)}>무시</Tool></div>)}
          {aiReview.suggestions.spacing.map(item => <div className={styles.checkRow} key={`ai-spacing-${item.paragraph}-${item.start}-${item.end}`}><span>{aiReview.paragraphs[item.paragraph].slice(item.start,item.end)} → {item.replacement}</span><Tool onClick={() => applyAiReview(item)}>적용</Tool><Tool onClick={() => ignoreAiReview(item)}>무시</Tool></div>)}</section>}
          {assessment.checks.map(c => <div key={c.label} className={styles.checkRow}>{c.ok ? "✓" : "!"} {c.label}</div>)}
          {assessment.warnings.map((w,i) => <button type="button" className={styles.checkRow} key={i} onClick={() => focusCheck(w.path, w.match)}>{w.label} · {w.match}</button>)}
          {assessment.spacingSuggestions.filter(s => !ignored.has(s.path+s.before)).map(s => <div className={styles.checkRow} key={s.path+s.before}><span>{s.before} → {s.after}</span><Tool onClick={() => applySpacing(s.before,s.after)}>적용</Tool><Tool onClick={() => setIgnored(v => new Set(v).add(s.path+s.before))}>무시</Tool></div>)}
          {visibleSplits.map(s => <div className={styles.checkRow} key={s.key}><span>문단 나누기 · {s.after.slice(0,36)}…</span><Tool onClick={() => { if (!editor) return; const pos = findTextPosition(editor,s.before+s.after); if (pos) { editor.chain().focus().setTextSelection(pos.from+s.before.length).run(); splitSelectedParagraph(editor); } }}>적용</Tool><Tool onClick={() => { setIgnored(v => new Set(v).add(s.key)); if (editor) ignoreParagraphBreak(editor,s.text,s.index); }}>무시</Tool></div>)}
          {assessment.bracketWarnings.map((w,i) => <div className={styles.checkRow} key={i}>괄호 짝 · {w.text.slice(0,80)}</div>)}{assessment.imageIssues.map(p => <div className={styles.checkRow} key={p}>그림 대체텍스트·캡션 확인 · {p}</div>)}{assessment.sourceIssues.map(p => <div className={styles.checkRow} key={p}>그림 출처 확인 · {p}</div>)}
        </div> : null}
      </aside>
    </div>
    <footer className={styles.statusBar}><span>글자 {plainBody.length.toLocaleString()}자</span><span>{Math.max(1,Math.ceil(plainBody.length/500))}분 읽기</span><span>문단 {column.sections.reduce((n,s) => n+(s.kind==="image"?0:s.body.length),0)}개</span><button type="button" onClick={() => setTab("checks")}>발행 전 확인 {checkCount}건</button><span>⌘Z 실행취소 · / 블록 메뉴</span></footer>
    {deleteRequest ? <div className={styles.backdrop} role="presentation"><section role="alertdialog" aria-modal="true" aria-label="삭제 확인" className={styles.dialog}><h3>{deleteRequest.label === "선택한 내용" ? "선택한 내용을" : `이 ${deleteRequest.label}${(deleteRequest.label.charCodeAt(deleteRequest.label.length-1)-0xac00)%28 > 0 ? "을" : "를"}`} 삭제할까요?</h3><p>삭제한 뒤에도 ⌘Z로 되돌릴 수 있어요.</p><div className={styles.buttons}><Tool onClick={() => setDeleteRequest(null)}>취소</Tool><button className={styles.danger} type="button" onClick={() => { editor?.chain().focus().deleteRange({ from: deleteRequest.from, to: deleteRequest.to }).run(); setDeleteRequest(null); }}>삭제</button></div></section></div> : null}
    {versions !== null ? <div className={styles.backdrop}>
      <section role="dialog" aria-modal="true" aria-label="버전 기록" className={styles.versionDialog}>
        <header><h3>{compare ? "발행본과 비교" : "버전 기록 · 최근 50개"}</h3><Tool onClick={() => { setVersions(null); setCompare(null); }}>닫기</Tool></header>
        {versionsLoading ? <p role="status">버전 기록을 불러오는 중입니다…</p> : compare ? <>
          <div className={styles.buttons}><Tool onClick={() => setCompare(null)}>← 버전 목록</Tool><span>{new Date(compare.created_at).toLocaleString("ko-KR")}</span><Tool onClick={() => restoreVersion(compare)}>이 버전으로 되돌리기</Tool></div>
          <div className={styles.compare}><div><b>선택한 버전</b><pre>{compare.data.sections.flatMap(s=>s.kind==="image"?[s.caption]:[s.heading,...s.body]).join("\n\n")}</pre></div><div><b>발행본</b><pre>{published?.sections.flatMap(s=>s.kind==="image"?[s.caption]:[s.heading,...s.body]).join("\n\n") ?? "발행본 없음"}</pre></div></div>
        </> : versions.length ? versions.map(v => <div key={v.id} className={styles.checkRow}><span>{new Date(v.created_at).toLocaleString("ko-KR")} · {v.kind}</span><Tool onClick={() => setCompare(v)}>발행본과 비교</Tool><Tool onClick={() => restoreVersion(v)}>되돌리기</Tool></div>) : <p>저장된 버전이 아직 없습니다.</p>}
      </section>
    </div> : null}
    {menu === "shortcuts" ? <div className={styles.backdrop}><section className={styles.dialog} role="dialog" aria-modal="true" aria-label="단축키"><h3>단축키</h3><p>{shortcuts}</p><Tool onClick={() => setMenu(null)}>닫기</Tool></section></div> : null}
  </div>;
}
