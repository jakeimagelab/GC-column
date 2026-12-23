"use client";

import { Extension, Mark, Node, type Editor, type JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import { Fragment, type Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection, TextSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { paragraphBreakSuggestions, safeHref } from "@/lib/columnEditorDoc";
import { columnSentences } from "@/lib/columnWebzine";
import { findAdRuleWarnings } from "@/lib/adRules";
import page from "@/app/column/[slug]/page.module.css";
import { AnswerView, AtomView, HeroView, SectionHeaderView, SectionView, SummaryView, pageStore, styleText } from "./columnEditorViews";
import styles from "./columnEditorV2.module.css";

export const BLOCK_TYPES = new Set(["paragraph", "lead", "pullQuote", "heading", "sectionHeader", "columnTitle", "shortAnswerTitle", "summaryPoint", "answerNote", "columnSection", "shortAnswerBox", "summaryBox", "columnFigure", "comparisonTable", "twoCards", "calloutCard", "columnFaq", "columnDivider", "blockquote", "bulletList", "orderedList"]);
// Blocks the hover handle can drag, move and delete.
export const MOVABLE_TYPES = new Set(["paragraph", "lead", "pullQuote", "heading", "blockquote", "bulletList", "orderedList", "columnFigure", "comparisonTable", "twoCards", "calloutCard", "columnFaq", "columnDivider", "columnSection", "summaryPoint"]);
const PROTECTED = new Set(["columnFigure", "comparisonTable", "twoCards", "calloutCard", "columnFaq", "columnSection", "shortAnswerBox", "summaryBox", "columnDivider"]);
export const blockLabels: Record<string, string> = { paragraph: "문단", lead: "리드문", heading: "소제목", pullQuote: "인용", blockquote: "인용", bulletList: "목록", orderedList: "번호 목록", summaryPoint: "요약 문장", answerNote: "보충 설명", columnFigure: "사진", comparisonTable: "표", twoCards: "카드", calloutCard: "강조 박스", columnFaq: "FAQ", columnSection: "섹션", shortAnswerBox: "짧은 답", summaryBox: "핵심 요약", columnDivider: "구분선" };

export type DeleteRequest = { from: number; to: number; label: string; type: string; preview: string };

function previewOf(node: PMNode | null | undefined) {
  if (!node) return "";
  const data = node.attrs.data as Record<string, unknown> | undefined;
  if (node.type.name === "columnFigure") return String(data?.caption ?? "");
  if (node.type.name === "columnFaq") return String(data?.q ?? "");
  if (node.type.name === "comparisonTable") return String(data?.caption ?? "");
  if (node.type.name === "calloutCard") return String(data?.title ?? "");
  if (node.type.name === "columnSection") return node.firstChild?.textContent ?? "";
  return node.textContent;
}

export function requestBlockDelete(editor: Editor, from: number, to: number, type = "내용") {
  const node = editor.state.doc.nodeAt(from);
  const preview = node && from + node.nodeSize === to ? previewOf(node) : editor.state.doc.textBetween(from, to, " ", " ");
  editor.view.dom.dispatchEvent(new CustomEvent<DeleteRequest>("column-editor-delete", { bubbles: true, detail: { from, to, type, label: blockLabels[type] ?? type, preview } }));
}

export function moveEditorBlock(editor: Editor, pos: number, direction: -1 | 1) {
  const state = editor.state;
  const $pos = state.doc.resolve(pos);
  const parent = $pos.parent, index = $pos.index(), other = index + direction;
  const node = parent.maybeChild(index), sibling = parent.maybeChild(other);
  const fixed = ["sectionHeader", "columnTitle", "shortAnswerTitle", "shortAnswerBox", "summaryBox"];
  if (!node || !sibling || fixed.includes(node.type.name) || fixed.includes(sibling.type.name)) return false;
  const start = direction === -1 ? pos - sibling.nodeSize : pos;
  const end = start + sibling.nodeSize + node.nodeSize;
  const replacement = Fragment.fromArray(direction === -1 ? [node, sibling] : [sibling, node]);
  if (!parent.canReplace(Math.min(index, other), Math.max(index, other) + 1, replacement)) return false;
  const tr = state.tr.replaceWith(start, end, replacement), target = direction === -1 ? start : start + sibling.nodeSize;
  tr.setSelection(node.isTextblock ? TextSelection.near(tr.doc.resolve(target + 1)) : NodeSelection.create(tr.doc, target));
  editor.view.dispatch(tr.scrollIntoView()); return true;
}

export function activeBlock(editor: Editor): { pos: number; node: PMNode } | null {
  const selection = editor.state.selection;
  if (selection instanceof NodeSelection) return { pos: selection.from, node: selection.node };
  const $pos = selection.$from;
  for (let depth = $pos.depth; depth > 0; depth--) {
    const node = $pos.node(depth);
    if (BLOCK_TYPES.has(node.type.name)) return { pos: $pos.before(depth), node };
  }
  return null;
}

const commonAttrs = { raw: { default: "" }, typography: { default: null }, no: { default: null }, en: { default: null } };
const textClasses: Record<string, string> = { lead: page.lead, pullQuote: page.pullQuote, heading: page.subheading };
function textExtension(name: string, tag = "p") {
  return Node.create({
    name, group: "block", content: "inline*", draggable: false,
    addAttributes: () => commonAttrs,
    parseHTML: () => [name === "paragraph" ? { tag: "p" } : { tag: `[data-column-node="${name}"]`, priority: 60 }],
    renderHTML: ({ node }) => {
      const attrs: Record<string, string> = { "data-column-node": name };
      if (textClasses[name]) attrs.class = textClasses[name];
      const style = styleText(node.attrs.typography);
      if (style) attrs.style = style;
      return [tag, attrs, 0];
    },
    ...(name === "columnTitle" ? { addNodeView: () => (props) => new HeroView(props) } : {}),
    ...(name === "sectionHeader" ? { addNodeView: () => (props) => new SectionHeaderView(props) } : {}),
  });
}
const groupViews = { columnSection: SectionView, shortAnswerBox: AnswerView, summaryBox: SummaryView };
function groupExtension(name: keyof typeof groupViews) {
  const content = name === "columnSection" ? "sectionHeader (paragraph|heading|lead|pullQuote|columnFigure|comparisonTable|calloutCard|twoCards|blockquote|bulletList|orderedList|columnDivider)*" : name === "shortAnswerBox" ? "shortAnswerTitle paragraph* answerNote?" : "summaryPoint*";
  const View = groupViews[name];
  return Node.create({
    name, group: "block", content, draggable: false, defining: true, isolating: true,
    addAttributes: () => ({ meta: { default: null }, hadInlineFigures: { default: false }, hadBodyStyles: { default: false }, eyebrow: { default: null }, hasNote: { default: false } }),
    parseHTML: () => [{ tag: `[data-column-node="${name}"]` }],
    renderHTML: () => ["section", { "data-column-node": name }, 0],
    addNodeView: () => (props) => new View(props),
  });
}
function dataExtension(name: string) {
  return Node.create({
    name, group: "block", atom: true, draggable: false, selectable: true,
    addAttributes: () => ({ data: { default: null }, placement: { default: null }, raw: { default: "" }, hadMetadata: { default: false }, originalData: { default: null }, typography: { default: null } }),
    parseHTML: () => [{ tag: `[data-column-node="${name}"]` }],
    renderHTML: () => [name === "columnDivider" ? "hr" : "div", { "data-column-node": name }],
    addNodeView: () => (props) => new AtomView(props),
  });
}
const Accent = Mark.create({ name: "accent", parseHTML: () => [{ tag: "span[data-accent]" }], renderHTML: () => ["span", { "data-accent": "", class: page.editorAccent }, 0] });
const LeadEmphasis = Mark.create({ name: "leadEmphasis", parseHTML: () => [{ tag: "span[data-lead-emphasis]" }], renderHTML: () => ["span", { "data-lead-emphasis": "", class: page.editorLeadEmphasis }, 0] });
const paragraphSuggestionKey = new PluginKey<Set<string>>("columnParagraphSuggestions");
export function isParagraphBreakIgnored(editor: Editor, text: string, index: number) {
  return paragraphSuggestionKey.getState(editor.state)?.has(`${text}:${index}`) ?? false;
}
export function ignoreParagraphBreak(editor: Editor, text: string, index: number) {
  editor.view.dispatch(editor.state.tr.setMeta(paragraphSuggestionKey, `${text}:${index}`).setMeta("addToHistory", false));
}
export type SplitRequest = { pos: number; text: string; index: number; rect: DOMRect };
export const flashKey = new PluginKey<{ from: number; to: number } | null>("columnFlash");
export function flashRange(editor: Editor, from: number, to: number) {
  editor.view.dispatch(editor.state.tr.setMeta(flashKey, { from, to }).setMeta("addToHistory", false));
  setTimeout(() => { if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(flashKey, null).setMeta("addToHistory", false)); }, 2400);
}

const placeholders: Record<string, string> = {
  paragraph: "새 문단을 쓰거나 + 를 눌러 카드 추가", shortAnswerTitle: "짧은 답 제목을 입력하세요.", summaryPoint: "핵심 요약을 입력하세요.",
  answerNote: "보충 설명 입력 (선택)", lead: "도입 문장을 입력하세요.", pullQuote: "인용문을 입력하세요.", heading: "소제목을 입력하세요.",
};

const ColumnSafety = Extension.create({
  name: "columnSafety",
  addKeyboardShortcuts() {
    return {
      "Mod-Shift-h": () => this.editor.commands.toggleHighlight(),
      "Mod-Shift-Enter": () => splitSelectedParagraph(this.editor),
      "Alt-ArrowUp": () => { const b = activeBlock(this.editor); return b ? moveEditorBlock(this.editor, b.pos, -1) : false; },
      "Alt-ArrowDown": () => { const b = activeBlock(this.editor); return b ? moveEditorBlock(this.editor, b.pos, 1) : false; },
    };
  },
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [new Plugin<{ from: number; to: number } | null>({
      key: flashKey,
      state: { init: () => null, apply: (tr, value) => tr.getMeta(flashKey) !== undefined ? tr.getMeta(flashKey) : value && { from: tr.mapping.map(value.from), to: tr.mapping.map(value.to) } },
      props: {
        decorations(state) {
          const flash = flashKey.getState(state);
          if (!flash) return null;
          const node = state.doc.nodeAt(flash.from);
          return DecorationSet.create(state.doc, [node && !node.isText && flash.to === flash.from + node.nodeSize
            ? Decoration.node(flash.from, flash.to, { class: styles.flashBlock })
            : Decoration.inline(flash.from, flash.to, { class: styles.flash })]);
        },
      },
    }), new Plugin<Set<string>>({
      key: paragraphSuggestionKey,
      state: { init: () => new Set(), apply: (tr, ignored) => tr.getMeta(paragraphSuggestionKey) ? new Set(ignored).add(tr.getMeta(paragraphSuggestionKey)) : ignored },
      props: {
        handleKeyDown(view, event) {
          if (event.key !== "Backspace" && event.key !== "Delete") return false;
          const sel = view.state.selection;
          if (!sel.empty) {
            let protectedNode: string | undefined;
            view.state.doc.nodesBetween(sel.from, sel.to, (node, pos) => {
              if (PROTECTED.has(node.type.name) && sel.from <= pos && sel.to >= pos + node.nodeSize) protectedNode ??= node.type.name;
            });
            if (protectedNode) { requestBlockDelete(editor, sel.from, sel.to, sel instanceof NodeSelection ? sel.node.type.name : protectedNode); return true; }
          } else {
            const $p = sel.$from;
            const before = event.key === "Backspace";
            if ((before && $p.parentOffset === 0) || (!before && $p.parentOffset === $p.parent.content.size)) {
              for (let depth = $p.depth; depth > 0; depth--) {
                const parent = $p.node(depth - 1), index = $p.index(depth - 1), adjacent = parent.maybeChild(index + (before ? -1 : 1));
                if (!adjacent) continue;
                if (PROTECTED.has(adjacent.type.name)) {
                  const from = before ? $p.before(depth) - adjacent.nodeSize : $p.after(depth);
                  requestBlockDelete(editor, from, from + adjacent.nodeSize, adjacent.type.name); return true;
                }
                break;
              }
            }
          }
          return false;
        },
        decorations(state) {
          const decorations: Decoration[] = [];
          const context = pageStore(editor).context;
          const $cursor = state.selection.$from;
          state.doc.descendants((node, pos) => {
            if (node.type.name === "shortAnswerBox") {
              const eyebrow = String(node.attrs.eyebrow || context?.column.shortAnswer?.eyebrow || "핵심 답변");
              decorations.push(Decoration.widget(pos + 1, () => { const span = document.createElement("span"); span.contentEditable = "false"; span.textContent = eyebrow; return span; }, { side: -1, key: `eyebrow:${eyebrow}`, ignoreSelection: true }));
              const keys = context?.keys ?? [];
              let notePos = pos + node.nodeSize - 1, last: { node: PMNode; pos: number } | undefined;
              node.forEach((child, offset) => {
                if (child.type.name === "answerNote") notePos = pos + 1 + offset;
                if (child.type.name === "paragraph" && child.textContent.trim()) last = { node: child, pos: pos + 1 + offset };
              });
              if (keys.length) decorations.push(Decoration.widget(notePos, () => {
                const list = document.createElement("ul"); list.className = page.keySentences; list.contentEditable = "false";
                keys.forEach((sentence, index) => { const item = document.createElement("li"); const inner = document.createElement(index ? "strong" : "span"); if (!index) inner.className = "key"; inner.textContent = sentence; item.append(inner); list.append(item); });
                return list;
              }, { side: -1, key: `keys:${keys.join("|")}`, ignoreSelection: true }));
              if (last && !last.node.textContent.split(/(?<=[.!?。])\s+/).some((sentence) => keys.includes(sentence.trim()))) {
                decorations.push(Decoration.node(last.pos, last.pos + last.node.nodeSize, { class: page.verdict }));
                const text = last.node.textContent;
                for (const name of [...new Set(context?.verdictNames ?? [])]) {
                  let index = text.indexOf(name);
                  while (index >= 0) { decorations.push(Decoration.inline(last.pos + 1 + index, last.pos + 1 + index + name.length, { nodeName: "em" })); index = text.indexOf(name, index + name.length); }
                }
              }
            }
            if (node.type.name === "columnSection" || node.type.name === "shortAnswerBox") sentenceHighlights(node, pos, context?.keys ?? [], decorations);
            if (!node.isTextblock) return;
            const text = node.textBetween(0, node.content.size, "", "\n");
            const placeholder = placeholders[node.type.name];
            if (placeholder && !node.content.size && (node.type.name !== "paragraph" || ($cursor.parent === node && state.selection.empty))) {
              decorations.push(Decoration.node(pos, pos + node.nodeSize, { "data-editor-empty": "", "data-placeholder": placeholder }));
            }
            for (const warning of findAdRuleWarnings(text)) if (warning.index + warning.match.length <= node.content.size) decorations.push(Decoration.inline(pos + 1 + warning.index, pos + 1 + warning.index + warning.match.length, { class: styles.adWarning }));
            if (node.type.name === "paragraph" && state.doc.resolve(pos).parent.type.name === "columnSection") for (const index of paragraphBreakSuggestions(text)) {
              if (paragraphSuggestionKey.getState(state)?.has(`${text}:${index}`)) continue;
              if (index > 0 && index < node.content.size) decorations.push(Decoration.widget(pos + 1 + index, () => {
                const dot = document.createElement("button");
                dot.type = "button"; dot.className = styles.splitDot; dot.contentEditable = "false"; dot.setAttribute("aria-label", "여기서 문단을 나눌까요?");
                dot.onmousedown = (event) => event.preventDefault();
                dot.onclick = () => editor.view.dom.dispatchEvent(new CustomEvent<SplitRequest>("column-editor-split", { bubbles: true, detail: { pos: pos + 1 + index, text, index, rect: dot.getBoundingClientRect() } }));
                return dot;
              }, { side: -1, key: `split:${pos}:${index}:${text}`, stopEvent: (event) => event.type === "mousedown" || event.type === "click" }));
            }
          });
          return DecorationSet.create(state.doc, decorations);
        },
      },
    })];
  },
});

export function columnExtensions() {
  return [
    StarterKit.configure({
      document: false, paragraph: false, heading: false, underline: false, link: false, horizontalRule: false, codeBlock: false, code: false,
      blockquote: { HTMLAttributes: { class: page.pullQuote } },
      bulletList: { HTMLAttributes: { class: page.editorList } }, orderedList: { HTMLAttributes: { class: page.editorList } },
      dropcursor: { color: "#B4553A", width: 2, class: styles.dropCursor },
    }),
    Node.create({ name: "doc", topNode: true, content: "columnTitle shortAnswerBox? summaryBox? (columnSection|columnFigure|columnFaq)*", addAttributes: () => ({ keySentences: { default: null } }) }),
    Underline.configure({ HTMLAttributes: { class: page.editorUnderline } }),
    Link.configure({ openOnClick: false, autolink: false, isAllowedUri: url => !!safeHref(url) }),
    Highlight.configure({ HTMLAttributes: { class: "key" } }),
    Accent, LeadEmphasis, ColumnSafety,
    ...[["paragraph", "p"], ["columnTitle", "h1"], ["sectionHeader", "h2"], ["lead", "p"], ["pullQuote", "blockquote"], ["heading", "h3"], ["shortAnswerTitle", "h2"], ["summaryPoint", "li"], ["answerNote", "small"]].map(([name, tag]) => textExtension(name, tag)),
    ...(["columnSection", "shortAnswerBox", "summaryBox"] as const).map(groupExtension),
    ...["columnFigure", "comparisonTable", "twoCards", "calloutCard", "columnFaq", "columnDivider"].map(dataExtension),
  ];
}

// Split a text selection in place, retaining both surrounding spans and
// ProseMirror marks as a single undoable transaction.
export function splitSelectedParagraph(editor: Editor) {
  const { state } = editor, { from, to, $from, $to } = state.selection;
  if (!$from.sameParent($to) || !$from.parent.isTextblock || !["paragraph", "lead", "pullQuote"].includes($from.parent.type.name)) return false;
  const node = $from.parent, start = $from.start(), end = $from.end(), pos = $from.before();
  const left = node.content.cut(0, from - start), selected = node.content.cut(from - start, to - start), right = node.content.cut(to - start, end - start);
  const parts = (from === to ? [left, right] : [left, selected, right]).filter(part => part.size > 0);
  if (parts.length < 2) return false;
  const paragraph = state.schema.nodes.paragraph;
  const replacement = Fragment.fromArray(parts.map(part => paragraph.create({ ...node.attrs, raw: "" }, part)));
  const tr = state.tr.replaceWith(pos, pos + node.nodeSize, replacement);
  const selectedStart = pos + 1 + (left.size ? left.size + 2 : 0);
  tr.setSelection(from !== to && selected.size ? TextSelection.create(tr.doc, selectedStart, selectedStart + selected.size) : TextSelection.near(tr.doc.resolve(Math.min(pos + parts[0].size + 3, tr.doc.content.size))));
  editor.view.dispatch(tr.scrollIntoView()); return true;
}

const newSection = (content: JSONContent) => ({ type: "columnSection", attrs: { meta: { id: `section-${crypto.randomUUID()}`, no: "01", kind: "section" } }, content: [{ type: "sectionHeader" }, content] });
export function insertAfterBlock(editor: Editor, content: JSONContent, explicitPos?: number) {
  const block = activeBlock(editor);
  const pos = explicitPos ?? (block ? block.pos + block.node.nodeSize : editor.state.doc.content.size);
  const parent = editor.state.doc.resolve(pos).parent;
  if (parent.type.name === "doc" && !["columnSection", "columnFigure", "columnFaq"].includes(content.type ?? "")) {
    return editor.chain().focus().insertContentAt(editor.state.doc.content.size, newSection(content)).run();
  }
  if (["summaryBox", "shortAnswerBox"].includes(parent.type.name) && content.type !== "paragraph") {
    return editor.chain().focus().insertContentAt(editor.state.doc.content.size, newSection(content)).run();
  }
  return editor.chain().focus().insertContentAt(pos, content).run();
}

// The published page bolds highlighted (형광펜) text and draws the highlight
// over the first sentence per section that is a key sentence or holds
// highlighted text; other key sentences are bold. The editor shows the same.
function sentenceHighlights(node: PMNode, pos: number, keys: string[], decorations: Decoration[]) {
  const blocks: { text: string; marked: number[]; pos: number }[] = [];
  node.forEach((child, offset) => {
    if (!["paragraph", "lead", "pullQuote"].includes(child.type.name)) return;
    const marked: number[] = [];
    child.forEach((text, at) => { if (text.isText && text.marks.some((mark) => mark.type.name === "highlight")) for (let i = 0; i < text.nodeSize; i++) marked.push(at + i); });
    blocks.push({ text: child.textBetween(0, child.content.size, "", "\n"), marked, pos: pos + 1 + offset });
  });
  const sentences = blocks.map((block) => columnSentences(block.text));
  let chosen: { block: number; start: number; end: number; text: string } | undefined;
  for (const [index, list] of sentences.entries()) {
    const match = list.find(({ text }) => keys.includes(text));
    if (match) { chosen = { block: index, ...match }; break; }
  }
  if (!chosen) for (const [index, list] of sentences.entries()) {
    const match = list.find(({ start, end }) => blocks[index].marked.some((offset) => start <= offset && offset < end));
    if (match) { chosen = { block: index, ...match }; break; }
  }
  if (chosen) decorations.push(Decoration.inline(blocks[chosen.block].pos + 1 + chosen.start, blocks[chosen.block].pos + 1 + chosen.end, { class: "key" }));
  for (const [index, list] of sentences.entries()) for (const sentence of list) {
    if (!keys.includes(sentence.text) || (chosen?.block === index && chosen.start === sentence.start)) continue;
    decorations.push(Decoration.inline(blocks[index].pos + 1 + sentence.start, blocks[index].pos + 1 + sentence.end, { style: "font-weight:700" }));
  }
}

// Drag a whole block by its handle (⠿): ProseMirror's own drop handling then
// moves it and the drop cursor shows where it will land.
export function beginBlockDrag(editor: Editor, pos: number, data: DataTransfer) {
  const { view } = editor;
  const selection = NodeSelection.create(view.state.doc, pos);
  view.dispatch(view.state.tr.setSelection(selection));
  const slice = selection.content();
  const { dom, text } = view.serializeForClipboard(slice);
  data.clearData();
  data.setData("text/html", dom.innerHTML);
  data.setData("text/plain", text);
  data.effectAllowed = "copyMove";
  const blockDom = view.nodeDOM(pos);
  if (blockDom instanceof HTMLElement) data.setDragImage(blockDom, 12, 12);
  view.dragging = { slice, move: true };
}
export function endBlockDrag(editor: Editor) {
  editor.view.dragging = null;
}
