"use client";

import { Extension, Mark, Node, type Editor, type JSONContent } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewContent, NodeViewWrapper, useEditorState, type NodeViewProps } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { Fragment } from "@tiptap/pm/model";
import { NodeSelection, TextSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { ColumnFigureImage } from "@/content/types";
import { typographyCss } from "@/lib/columnTypography";
import { useFitColumnLine } from "@/components/ColumnTextStyle";
import { useRef } from "react";
import { paragraphBreakSuggestions, safeHref } from "@/lib/columnEditorDoc";
import { findAdRuleWarnings } from "@/lib/adRules";
import { ColumnFigureEditor } from "./ColumnFigureEditor";
import styles from "./columnEditorV2.module.css";

export const BLOCK_TYPES = new Set(["paragraph", "lead", "pullQuote", "heading", "sectionHeader", "columnTitle", "shortAnswerTitle", "summaryPoint", "answerNote", "columnSection", "shortAnswerBox", "summaryBox", "columnFigure", "comparisonTable", "twoCards", "calloutCard", "columnFaq", "blockquote", "bulletList", "orderedList"]);
const PROTECTED = new Set(["columnFigure", "comparisonTable", "twoCards", "calloutCard", "columnFaq", "columnSection", "shortAnswerBox", "summaryBox"]);
const labels: Record<string, string> = { paragraph: "문단", lead: "리드문", heading: "소제목", pullQuote: "인용문", blockquote: "인용문", bulletList: "목록", orderedList: "번호 목록", summaryPoint: "요약 문장", answerNote: "보충 설명", columnFigure: "사진", comparisonTable: "비교표", twoCards: "카드", calloutCard: "강조 박스", columnFaq: "FAQ", columnSection: "섹션", shortAnswerBox: "짧은 답", summaryBox: "핵심 요약" };

export type DeleteRequest = { from: number; to: number; label: string };
export function requestBlockDelete(editor: Editor, from: number, to: number, type = "내용") {
  editor.view.dom.dispatchEvent(new CustomEvent<DeleteRequest>("column-editor-delete", { bubbles: true, detail: { from, to, label: labels[type] ?? type } }));
}

export function moveEditorBlock(editor: Editor, pos: number, direction: -1 | 1) {
  const state = editor.state;
  const $pos = state.doc.resolve(pos);
  const parent = $pos.parent, index = $pos.index(), other = index + direction;
  const node = parent.maybeChild(index), sibling = parent.maybeChild(other);
  if (!node || !sibling || ["sectionHeader", "columnTitle", "shortAnswerTitle"].includes(node.type.name) || ["sectionHeader", "columnTitle", "shortAnswerTitle"].includes(sibling.type.name)) return false;
  const start = direction === -1 ? pos - sibling.nodeSize : pos;
  const end = start + sibling.nodeSize + node.nodeSize;
  const replacement = Fragment.fromArray(direction === -1 ? [node, sibling] : [sibling, node]);
  if (!parent.canReplace(Math.min(index, other), Math.max(index, other) + 1, replacement)) return false;
  const tr = state.tr.replaceWith(start, end, replacement), target = direction === -1 ? start : start + sibling.nodeSize;
  if (node.type.spec.selectable !== false) tr.setSelection(NodeSelection.create(tr.doc, target));
  editor.view.dispatch(tr.scrollIntoView()); return true;
}

export function activeBlock(editor: Editor): { pos: number; node: import("@tiptap/pm/model").Node } | null {
  const selection = editor.state.selection;
  if (selection instanceof NodeSelection) return { pos: selection.from, node: selection.node };
  const $pos = selection.$from;
  for (let depth = $pos.depth; depth > 0; depth--) {
    const node = $pos.node(depth);
    if (BLOCK_TYPES.has(node.type.name)) return { pos: $pos.before(depth), node };
  }
  return null;
}

function BlockHandle({ editor, getPos, node }: NodeViewProps) {
  const pos = () => getPos();
  const fixed = ["sectionHeader", "columnTitle", "shortAnswerTitle"].includes(node.type.name);
  return <span className={styles.handle} contentEditable={false}>
    <button type="button" title="문단 선택 · 끌어서 이동" aria-label="블록 선택 또는 이동" data-drag-handle={!fixed ? "" : undefined} draggable={!fixed} onClick={() => {
      const p = pos(); if (p === undefined) return;
      if (node.isTextblock && node.content.size > 0) editor.chain().focus().setTextSelection({ from: p + 1, to: p + node.nodeSize - 1 }).run();
      else editor.chain().focus().setNodeSelection(p).run();
    }}>⋮⋮</button>
    {!fixed ? <><button type="button" aria-label="블록 위로 이동" onClick={() => { const p = pos(); if (p !== undefined) moveEditorBlock(editor, p, -1); }}>↑</button>
      <button type="button" aria-label="블록 아래로 이동" onClick={() => { const p = pos(); if (p !== undefined) moveEditorBlock(editor, p, 1); }}>↓</button></> : null}
    {!["columnTitle", "sectionHeader", "shortAnswerTitle"].includes(node.type.name) ? <button type="button" aria-label="블록 삭제" onClick={() => { const p = pos(); if (p !== undefined) requestBlockDelete(editor, p, p + node.nodeSize, node.type.name); }}>×</button> : null}
  </span>;
}

function TextView(props: NodeViewProps) {
  const { node } = props;
  const type = node.type.name;
  const tag = type === "columnTitle" ? "h1" : type === "sectionHeader" || type === "shortAnswerTitle" ? "h2" : type === "heading" ? "h3" : type === "pullQuote" ? "blockquote" : "p";
  const lineRef = useRef<HTMLDivElement>(null);
  useFitColumnLine(lineRef, node.attrs.typography ?? undefined, node);
  const sectionNo = useEditorState({ editor: props.editor, selector: ({ editor }) => {
    if (type !== "sectionHeader") return "";
    let number = 0;
    const position = props.getPos();
    editor.state.doc.forEach((child, offset) => { if (child.type.name === "columnSection" && position !== undefined && offset < position) number++; });
    return String(number || 1).padStart(2, "0");
  } });
  return <NodeViewWrapper className={styles.block} data-node-type={type} data-fit-line={node.attrs.typography?.fitLine || undefined}>
    <BlockHandle {...props} />
    {type === "sectionHeader" ? <div className={styles.sectionLabel} contentEditable={false}><b>{sectionNo}</b><input aria-label="영문 섹션 라벨" value={node.attrs.en ?? ""} placeholder="ENGLISH LABEL" onChange={e => props.updateAttributes({ en: e.target.value })} /></div> : null}
    <div ref={lineRef} data-text-tag={tag} className={styles.nodeText} style={typographyCss(node.attrs.typography)}><NodeViewContent /></div>
  </NodeViewWrapper>;
}

function GroupView(props: NodeViewProps) {
  const type = props.node.type.name;
  return <NodeViewWrapper className={styles.group} data-node-type={type}>
    <BlockHandle {...props} />
    {type === "shortAnswerBox" || type === "summaryBox" ? <div className={styles.eyebrow} contentEditable={false}>{type === "shortAnswerBox" ? props.node.attrs.eyebrow || "짧은 답" : "핵심 요약"}</div> : null}
    <NodeViewContent className={styles.groupContent} />
  </NodeViewWrapper>;
}

function DataView(props: NodeViewProps) {
  const { node, editor, getPos, updateAttributes } = props;
  const data = node.attrs.data;
  const update = (next: unknown) => updateAttributes({ data: next });
  const remove = () => { const pos = getPos(); if (pos !== undefined) requestBlockDelete(editor, pos, pos + node.nodeSize, node.type.name); };
  const move = (dir: -1 | 1) => { const pos = getPos(); if (pos !== undefined) moveEditorBlock(editor, pos, dir); };
  const field = (label: string, value: string, onChange: (value: string) => void, multi = false) => <label className={styles.dataField}>{label}{multi ? <textarea value={value} onChange={e => onChange(e.target.value)} rows={3} /> : <input value={value} onChange={e => onChange(e.target.value)} />}</label>;
  let body;
  if (node.type.name === "columnFigure") {
    const figure = data as ColumnFigureImage & { kind?: string };
    let number = 0; const p = getPos();
    editor.state.doc.descendants((n, pos) => { if (n.type.name === "columnFigure" && p !== undefined && pos <= p) number++; });
    body = figure.kind === "layers" ? <div className={styles.dataBox}><b>피부층 도해</b>{field("캡션", figure.caption, caption => update({ ...figure, caption }))}</div>
      : <ColumnFigureEditor figure={figure} number={number || 1} fieldPath={`doc-${getPos() ?? 0}`} onChange={update} onMove={move} onDelete={remove} />;
  } else if (node.type.name === "comparisonTable") {
    const table = data as { caption?: string; head: string[]; rows: string[][] };
    body = <div className={styles.dataBox}>{field("표 제목", table.caption ?? "", caption => update({ ...table, caption }))}<div className={styles.tableScroll}><table><thead><tr>{table.head.map((cell, j) => <th key={j}><input aria-label={`표 제목 ${j + 1}`} value={cell} onChange={e => update({ ...table, head: table.head.map((v, i) => i === j ? e.target.value : v) })} /></th>)}</tr></thead><tbody>{table.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}><textarea aria-label={`표 ${i + 1}행 ${j + 1}열`} value={cell} onChange={e => update({ ...table, rows: table.rows.map((r, ri) => ri === i ? r.map((v, ci) => ci === j ? e.target.value : v) : r) })} /></td>)}</tr>)}</tbody></table></div><button type="button" onClick={() => update({ ...table, rows: [...table.rows, table.head.map(() => "")] })}>+ 행 추가</button><button type="button" onClick={() => update({ ...table, head: [...table.head, ""], rows: table.rows.map(r => [...r, ""]) })}>+ 열 추가</button></div>;
  } else if (node.type.name === "columnFaq") {
    body = <div className={styles.dataBox}><div className={styles.eyebrow}>FAQ</div>{field("질문", data.q ?? "", q => update({ ...data, q }))}{field("답변", data.a ?? "", a => update({ ...data, a }), true)}{data.summary !== undefined ? field("짧은 답변", data.summary, summary => update({ ...data, summary }), true) : null}{!data.a?.trim() ? <small>[원장 확인] 답변을 입력하세요.</small> : <label><input type="checkbox" checked={!data.needsReview} onChange={e => update({ ...data, needsReview: !e.target.checked })}/> 답변 원장 확인</label>}{data.summary ? <label><input type="checkbox" checked={!data.summaryNeedsReview} onChange={e => update({ ...data, summaryNeedsReview: !e.target.checked })}/> 요약 원장 확인</label> : null}</div>;
  } else {
    const records: { eyebrow: string; title: string; body: string }[] = node.type.name === "twoCards" ? data.items : [data];
    body = <div className={node.type.name === "twoCards" ? styles.twoCards : styles.dataBox}>{records.map((record, i) => <div key={i}>{(["eyebrow", "title", "body"] as const).map((key, j) => <span key={key}>{field(["영문 라벨", "제목", "본문"][j], record[key] ?? "", value => {
      const next = records.map((r, index) => index === i ? { ...r, [key]: value } : r);
      update(node.type.name === "twoCards" ? { items: next } : next[0]);
    }, key === "body")}</span>)}</div>)}</div>;
  }
  return <NodeViewWrapper className={styles.block} data-node-type={node.type.name} contentEditable={false}><BlockHandle {...props}/>{body}</NodeViewWrapper>;
}

const commonAttrs = { raw: { default: "" }, typography: { default: null }, no: { default: null }, en: { default: null } };
function textExtension(name: string, tag = "p") {
  return Node.create({
    name, group: "block", content: "inline*", draggable: true,
    addAttributes: () => commonAttrs,
    parseHTML: () => [{ tag: name === "paragraph" ? "p" : `[data-column-node="${name}"]` }],
    renderHTML: () => [tag, { "data-column-node": name }, 0],
    addNodeView: () => ReactNodeViewRenderer(TextView),
  });
}
function groupExtension(name: string) {
  const content = name === "columnSection" ? "sectionHeader (paragraph|heading|lead|pullQuote|columnFigure|comparisonTable|calloutCard|twoCards|blockquote|bulletList|orderedList)*" : name === "shortAnswerBox" ? "shortAnswerTitle paragraph* answerNote?" : "summaryPoint*";
  return Node.create({
    name, group: "block", content, draggable: true, defining: true, isolating: true,
    addAttributes: () => ({ meta: { default: null }, hadInlineFigures: { default: false }, hadBodyStyles: { default: false }, eyebrow: { default: null }, hasNote: { default: false } }),
    parseHTML: () => [{ tag: `[data-column-node="${name}"]` }],
    renderHTML: () => ["section", { "data-column-node": name }, 0],
    addNodeView: () => ReactNodeViewRenderer(GroupView),
  });
}
function dataExtension(name: string) {
  return Node.create({
    name, group: "block", atom: true, draggable: true, selectable: true,
    addAttributes: () => ({ data: { default: null }, placement: { default: null }, raw: { default: "" }, hadMetadata: { default: false }, originalData: { default: null }, typography: { default: null } }),
    parseHTML: () => [{ tag: `[data-column-node="${name}"]` }],
    renderHTML: () => ["div", { "data-column-node": name }],
    addNodeView: () => ReactNodeViewRenderer(DataView),
  });
}
const Accent = Mark.create({ name: "accent", parseHTML: () => [{ tag: "span[data-accent]" }], renderHTML: () => ["span", { "data-accent": "" }, 0] });
const LeadEmphasis = Mark.create({ name: "leadEmphasis", parseHTML: () => [{ tag: "span[data-lead-emphasis]" }], renderHTML: () => ["span", { "data-lead-emphasis": "" }, 0] });
const paragraphSuggestionKey = new PluginKey<Set<string>>("columnParagraphSuggestions");
export function isParagraphBreakIgnored(editor: Editor, text: string, index: number) {
  return paragraphSuggestionKey.getState(editor.state)?.has(`${text}:${index}`) ?? false;
}
export function ignoreParagraphBreak(editor: Editor, text: string, index: number) {
  editor.view.dispatch(editor.state.tr.setMeta(paragraphSuggestionKey, `${text}:${index}`).setMeta("addToHistory", false));
}

const ColumnSafety = Extension.create({
  name: "columnSafety",
  addKeyboardShortcuts() {
    return {
      "Mod-Shift-h": () => this.editor.commands.toggleHighlight(),
      "Alt-ArrowUp": () => { const b = activeBlock(this.editor); return b ? moveEditorBlock(this.editor, b.pos, -1) : false; },
      "Alt-ArrowDown": () => { const b = activeBlock(this.editor); return b ? moveEditorBlock(this.editor, b.pos, 1) : false; },
    };
  },
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [new Plugin<Set<string>>({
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
            if (protectedNode) { requestBlockDelete(editor, sel.from, sel.to, protectedNode); return true; }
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
          const selection = state.selection;
          if (selection instanceof NodeSelection && BLOCK_TYPES.has(selection.node.type.name)) {
            decorations.push(Decoration.node(selection.from, selection.to, { class: styles.activeBlock }));
          } else {
            const $from = selection.$from;
            for (let depth = $from.depth; depth > 0; depth--) if (BLOCK_TYPES.has($from.node(depth).type.name)) {
              decorations.push(Decoration.node($from.before(depth), $from.after(depth), { class: styles.activeBlock }));
              break;
            }
          }
          state.doc.descendants((node, pos) => {
            if (!node.isTextblock) return;
            const text = node.textBetween(0, node.content.size, "", "\n");
            for (const warning of findAdRuleWarnings(text)) if (warning.index + warning.match.length <= node.content.size) decorations.push(Decoration.inline(pos + 1 + warning.index, pos + 1 + warning.index + warning.match.length, { class: styles.adWarning }));
            if (node.type.name === "paragraph") for (const index of paragraphBreakSuggestions(text)) {
              if (paragraphSuggestionKey.getState(state)?.has(`${text}:${index}`)) continue;
              if (index > 0 && index < node.content.size) decorations.push(Decoration.widget(pos + 1 + index, () => {
                const span = document.createElement("span"); span.className = styles.splitSuggestion; span.contentEditable = "false"; span.title = "문단 나누기 제안";
                const apply = document.createElement("button"), ignore = document.createElement("button");
                apply.type = ignore.type = "button"; apply.textContent = "적용"; ignore.textContent = "무시";
                apply.onmousedown = ignore.onmousedown = event => event.preventDefault();
                apply.onclick = () => { editor.chain().focus().setTextSelection(pos + 1 + index).run(); splitSelectedParagraph(editor); };
                ignore.onclick = () => ignoreParagraphBreak(editor, text, index);
                span.append(apply, ignore); return span;
              }, { side: -1, stopEvent: event => event.type === "mousedown" || event.type === "click" }));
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
    StarterKit.configure({ document: false, paragraph: false, heading: false, underline: false, link: false }),
    Node.create({ name: "doc", topNode: true, content: "columnTitle shortAnswerBox? summaryBox? (columnSection|columnFigure|columnFaq)*", addAttributes: () => ({ keySentences: { default: null } }) }),
    Underline, Link.configure({ openOnClick: false, autolink: false, isAllowedUri: url => !!safeHref(url) }), Highlight,
    Placeholder.configure({ placeholder: "글을 입력하거나 /를 눌러 블록 추가" }),
    Accent, LeadEmphasis, ColumnSafety,
    ...[["paragraph", "p"], ["columnTitle", "h1"], ["sectionHeader", "h2"], ["lead", "p"], ["pullQuote", "blockquote"], ["heading", "h3"], ["shortAnswerTitle", "h2"], ["summaryPoint", "p"], ["answerNote", "p"]].map(([name, tag]) => textExtension(name, tag)),
    ...["columnSection", "shortAnswerBox", "summaryBox"].map(groupExtension),
    ...["columnFigure", "comparisonTable", "twoCards", "calloutCard", "columnFaq"].map(dataExtension),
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

export function insertAfterBlock(editor: Editor, content: JSONContent, explicitPos?: number) {
  const block = activeBlock(editor);
  const pos = explicitPos ?? (block ? block.pos + block.node.nodeSize : editor.state.doc.content.size);
  const parent = editor.state.doc.resolve(pos).parent;
  if (parent.type.name === "doc" && !["columnSection", "columnFigure", "columnFaq"].includes(content.type ?? "")) {
    return editor.chain().focus().insertContentAt(editor.state.doc.content.size, { type: "columnSection", attrs: { meta: { id: `section-${crypto.randomUUID()}`, no: "01", kind: "section" } }, content: [{ type: "sectionHeader" }, content] }).run();
  }
  if (["summaryBox", "shortAnswerBox"].includes(parent.type.name) && content.type !== "paragraph") {
    return editor.chain().focus().insertContentAt(editor.state.doc.content.size, { type: "columnSection", attrs: { meta: { id: `section-${crypto.randomUUID()}`, no: "01", kind: "section" } }, content: [{ type: "sectionHeader" }, content] }).run();
  }
  return editor.chain().focus().insertContentAt(pos, content).run();
}
