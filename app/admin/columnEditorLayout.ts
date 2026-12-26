"use client";

// The public page's text layout (lib/columnTextLayout.ts), shown in the
// editor as decorations: the same no-break groups, line breaks, highlighted
// sentence, bold key sentences and conclusion styling, on the text being
// edited. components/ColumnRichText.tsx draws the same on the public page.

import type { Node as PMNode } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";
import { Decoration } from "@tiptap/pm/view";
import { answerLayouts, BREAK_CLASS, hiddenOnWeb, LAYOUT_CLASS, plainLayout, sectionLayouts, titleLayout, type LayoutBlock, type TextLayout } from "@/lib/columnTextLayout";
import page from "@/app/column/[slug]/page.module.css";

export type LayoutContext = { keys: string[]; verdictNames: string[]; eyebrow?: string };

export function blockText(node: PMNode): LayoutBlock {
  const marked: number[] = [];
  node.forEach((child, offset) => {
    if (child.isText && child.marks.some((mark) => mark.type.name === "highlight")) for (let i = 0; i < child.nodeSize; i++) marked.push(offset + i);
  });
  return { text: node.textBetween(0, node.content.size, "", "\n"), marked, manual: node.attrs.manualBreaks === true };
}

function element(tag: string, className: string, text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function applyLayout(layout: TextLayout | undefined, node: PMNode, pos: number, out: Decoration[], cursor: number) {
  if (!layout) return;
  const start = pos + 1;
  for (const range of layout.ranges) {
    if (range.to <= range.from) continue;
    // Spaces being typed at a line's end show until the cursor leaves them.
    if (range.kind === "trail" && start + range.from < cursor && cursor <= start + range.to) continue;
    // Review notes are hidden like on the page; the editor marks them from
    // outside the text (EditorInlineAids), as anything inside would change
    // how the paragraph wraps.
    out.push(Decoration.inline(start + range.from, start + range.to, range.kind === "hide" ? { class: LAYOUT_CLASS.hide, "data-review": range.label ?? "" } : { class: LAYOUT_CLASS[range.kind] }));
    // The page draws an automatic line end in CSS (.le::after), where a cursor
    // cannot stand behind it. Here it is a <br>, so the start of the next line
    // is a place of its own.
    if (range.kind === "lineEnd") out.push(Decoration.widget(start + range.to, () => document.createElement("br"), { side: -1, raw: true, key: "line-end", marks: node.childAfter(range.from).node?.marks ?? [] }));
  }
  for (const item of layout.breaks) {
    if (item.kind === "hard") continue;
    const breakNode = node.childAfter(item.at).node;
    out.push(Decoration.inline(start + item.at, start + item.at + 1, { class: BREAK_CLASS[item.kind]! }));
    out.push(Decoration.widget(start + item.at, () => element("span", "", " "), { side: -1, key: "space", marks: breakNode?.marks ?? [] }));
  }
  if (layout.verdict) out.push(Decoration.node(pos, pos + node.nodeSize, { class: page.verdict }));
}

function markHidden(node: PMNode, pos: number, parent: string, out: Decoration[]) {
  const text = node.textBetween(0, node.content.size, "", "\n");
  if (!hiddenOnWeb(node.type.name, text, parent)) return;
  out.push(Decoration.node(pos, pos + node.nodeSize, { "data-web-hidden": text.trim() ? "review" : "empty" }));
}

// The blocks whose line breaks can be set by hand (columnManualBreaks.ts) with
// their layout: the title and the short answer's title and paragraphs.
export type BreakBlock = { node: PMNode; pos: number; layout: TextLayout };
function answerBlocks(answer: PMNode, pos: number, context: LayoutContext) {
  let title: { node: PMNode; pos: number } | undefined;
  const paragraphs: { node: PMNode; pos: number }[] = [];
  answer.forEach((node, offset) => {
    if (node.type.name === "shortAnswerTitle") title = { node, pos: pos + 1 + offset };
    if (node.type.name === "paragraph") paragraphs.push({ node, pos: pos + 1 + offset });
  });
  const layouts = answerLayouts(title ? blockText(title.node) : { text: "", marked: [] }, paragraphs.map((item) => blockText(item.node)), context.keys, context.verdictNames);
  const blocks: BreakBlock[] = [...(title ? [{ ...title, layout: layouts.title }] : []), ...paragraphs.map((item, index) => ({ ...item, layout: layouts.paragraphs[index] }))];
  return { blocks, keyListHighlight: layouts.keyListHighlight };
}
export function breakBlocks(doc: PMNode, context: LayoutContext): BreakBlock[] {
  const blocks: BreakBlock[] = [];
  doc.forEach((node, pos) => {
    if (node.type.name === "columnTitle") blocks.push({ node, pos, layout: titleLayout(blockText(node)) });
    if (node.type.name === "shortAnswerBox") blocks.push(...answerBlocks(node, pos, context).blocks);
  });
  return blocks;
}

export function layoutDecorations(state: EditorState, context: LayoutContext) {
  const out: Decoration[] = [];
  const cursor = state.selection.head;
  state.doc.forEach((node, offset) => {
    const pos = offset;
    if (node.type.name === "columnTitle") {
      applyLayout(titleLayout(blockText(node)), node, pos, out, cursor);
      return;
    }
    if (node.type.name === "shortAnswerBox") {
      const eyebrow = String(node.attrs.eyebrow || context.eyebrow || "핵심 답변");
      out.push(Decoration.widget(pos + 1, () => element("span", "", eyebrow), { side: -1, key: `eyebrow:${eyebrow}`, ignoreSelection: true }));
      let notePos = pos + node.nodeSize - 1;
      node.forEach((child, childOffset) => {
        const at = pos + 1 + childOffset;
        if (child.type.name === "answerNote") { notePos = at; applyLayout(plainLayout(blockText(child).text), child, at, out, cursor); }
        markHidden(child, at, "shortAnswerBox", out);
      });
      const { blocks, keyListHighlight } = answerBlocks(node, pos, context);
      for (const block of blocks) applyLayout(block.layout, block.node, block.pos, out, cursor);
      if (context.keys.length) {
        const keys = context.keys, first = keyListHighlight;
        out.push(Decoration.widget(notePos, () => {
          const list = element("ul", page.keySentences);
          keys.forEach((sentence, index) => { const item = element("li", ""); item.append(element(index === 0 && first ? "span" : "strong", index === 0 && first ? "key" : "", sentence)); list.append(item); });
          return list;
        }, { side: -1, key: `keys:${first}:${keys.join("|")}`, ignoreSelection: true }));
      }
      return;
    }
    if (node.type.name === "summaryBox") {
      node.forEach((child, childOffset) => {
        const at = pos + 1 + childOffset;
        applyLayout(plainLayout(blockText(child).text), child, at, out, cursor);
        markHidden(child, at, "summaryBox", out);
      });
      return;
    }
    if (node.type.name !== "columnSection") return;
    const children: { node: PMNode; pos: number }[] = [];
    node.forEach((child, childOffset) => children.push({ node: child, pos: pos + 1 + childOffset }));
    const layouts = sectionLayouts(children.map(({ node: child }) => ({ type: child.type.name, ...(child.isTextblock ? blockText(child) : { text: "", marked: [] }) })), context.keys);
    children.forEach(({ node: child, pos: at }, index) => {
      if (child.type.name === "sectionHeader") { applyLayout(plainLayout(blockText(child).text), child, at, out, cursor); return; }
      if (child.isTextblock) {
        applyLayout(layouts[index], child, at, out, cursor);
        markHidden(child, at, "columnSection", out);
        return;
      }
      // Lists and quotes: their paragraphs keep the author's line breaks.
      child.descendants((inner, innerPos) => {
        if (!inner.isTextblock) return true;
        applyLayout(plainLayout(blockText(inner).text), inner, at + 1 + innerPos, out, cursor);
        if (inner.textContent.trim()) markHidden(inner, at + 1 + innerPos, "columnSection", out);
        return false;
      });
    });
  });
  return out;
}
