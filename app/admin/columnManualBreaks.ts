"use client";

// Line breaks the editor sets by hand in the column title, the short-answer
// title and the short-answer paragraphs. Such a block starts out with the
// automatic breaks (lib/titleLines.ts; the conclusion reads as one line). Once
// a break in it is added or removed it becomes a "manualBreaks" block: the
// breaks on screen are first written into the text, so no other line moves,
// then the edit is applied, in one undo step. From then on the text's own line
// breaks are all there is (lib/columnTextLayout.ts).

import { Extension, type Editor } from "@tiptap/core";
import { Fragment, type Mark, type Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Mapping } from "@tiptap/pm/transform";
import { closeHistory, isHistoryTransaction } from "@tiptap/pm/history";
import type { EditorView } from "@tiptap/pm/view";
import { LAYOUT_CLASS, manualBreakEdits, type TextLayout } from "@/lib/columnTextLayout";
import { breakBlocks, type BreakBlock, type LayoutContext } from "./columnEditorLayout";

// Set on transactions that already took care of the breaks. `undoable` is the
// cursor right after a break put inside a word: Backspace there takes back just
// the break, with no space left behind.
export const manualBreaksKey = new PluginKey<number | null>("columnManualBreaks");
type Meta = { undoable?: number };

const SPACE = /[ \t\u00a0]/;
const textOf = (node: PMNode) => node.textBetween(0, node.content.size, "", "\n");
const isManual = (node: PMNode) => node.attrs.manualBreaks === true;
const lineEnds = (layout: TextLayout) => layout.ranges.filter((range) => range.kind === "lineEnd");
const isFlat = (layout: TextLayout, at: number) => layout.breaks.some((item) => item.at === at && item.kind === "flat");

type Edit = { from: number; to: number; text: string };

function replaceText(tr: Transaction, { from, to, text }: Edit, marks: readonly Mark[] = []) {
  const { schema } = tr.doc.type;
  tr.replaceWith(from, to, text === "\n" ? schema.nodes.hardBreak.create(null, null, marks) : text ? schema.text(text, marks) : Fragment.empty);
}

// Writes the block's automatic breaks into its text and marks it as manual.
// `tr` must not have changed the block yet.
function toManual(tr: Transaction, { node, pos, layout }: BreakBlock) {
  if (isManual(node)) return;
  for (const edit of manualBreakEdits(layout).reverse()) replaceText(tr, { from: pos + 1 + edit.from, to: pos + 1 + edit.to, text: edit.text }, node.childAfter(edit.from).node?.marks);
  tr.setNodeAttribute(pos, "manualBreaks", true);
}

// Marks a space between two runs of text shares with both of them.
function sharedMarks(doc: PMNode, from: number, to: number) {
  const before = doc.resolve(from).nodeBefore, after = doc.resolve(to).nodeAfter;
  return before && after ? before.marks.filter((mark) => mark.isInSet(after.marks)) : [];
}

// Joins the lines around the break at `at`, one space apart.
function joinLines(tr: Transaction, at: number, plain: boolean) {
  const $at = tr.doc.resolve(at), start = $at.start(), text = textOf($at.parent);
  let from = at - start, to = from + 1;
  if (!plain) {
    while (from > 0 && SPACE.test(text[from - 1])) from--;
    while (to < text.length && SPACE.test(text[to])) to++;
  }
  // Beside an empty line only the break itself goes.
  const beside = (char: string | undefined) => char !== undefined && char !== "\n";
  const spaced = !plain && beside(text[from - 1]) && beside(text[to]);
  if (!spaced) { from = at - start; to = from + 1; }
  replaceText(tr, { from: start + from, to: start + to, text: spaced ? " " : "" }, sharedMarks(tr.doc, start + from, start + to));
  return { before: start + from, after: start + from + (spaced ? 1 : 0) };
}

export type BreakKey = "Backspace" | "Delete" | "Enter";

// The transaction for a key press that adds or removes a line break, or null
// when it is an ordinary edit.
export function breakKeyEdit(state: EditorState, key: BreakKey, context: LayoutContext): Transaction | null {
  const { selection } = state;
  const { $from, $to } = selection;
  if (!(selection instanceof TextSelection) || !$from.sameParent($to) || !$from.depth) return null;
  const pos = $from.before();
  const block = breakBlocks(state.doc, context).find((item) => item.pos === pos);
  if (!block) return null;
  const tr = closeHistory(state.tr);
  const offset = $from.parentOffset;
  const meta: Meta = {};
  const done = (cursor: number) => tr.setSelection(TextSelection.create(tr.doc, cursor)).setMeta(manualBreaksKey, meta).scrollIntoView();
  const auto = isManual(block.node) ? [] : lineEnds(block.layout);

  if (key === "Enter") {
    const marks = state.storedMarks ?? $from.marks();
    toManual(tr, block);
    let from = tr.mapping.map($from.pos), to = tr.mapping.map($to.pos);
    const text = textOf(tr.doc.resolve(from).parent), start = tr.doc.resolve(from).start();
    const cursor = from;
    while (from > start && SPACE.test(text[from - start - 1])) from--;
    while (to - start < text.length && SPACE.test(text[to - start])) to++;
    const inWord = selection.empty && from === cursor && to === cursor && /\S/.test(text[from - start - 1] ?? "") && /\S/.test(text[to - start] ?? "");
    replaceText(tr, { from, to, text: "\n" }, marks);
    if (inWord) meta.undoable = from + 1;
    done(from + 1);
    return tr.ensureMarks(marks);
  }

  if (!selection.empty) return null;
  const text = textOf(block.node);
  const range = auto.find((item) => key === "Backspace" ? item.to === offset : item.from <= offset && offset < item.to);
  const at = range ? range.from : key === "Backspace" ? offset - 1 : offset;
  if (!range && text[at] !== "\n") return null;
  if (!range && isFlat(block.layout, at)) {
    // Shown as a space: it goes like one.
    return done(tr.delete($from.start() + at, $from.start() + at + 1).mapping.map($from.pos));
  }
  toManual(tr, block);
  const joined = joinLines(tr, tr.mapping.map($from.start() + at), key === "Backspace" && manualBreaksKey.getState(state) === $from.pos);
  return done(key === "Backspace" ? joined.after : joined.before);
}

// Every other way to add or remove a break (typing over a selection, cut,
// paste, input methods): turns the changed blocks into manual ones, as part of
// the same undo step.
export function followBreaks(transactions: readonly Transaction[], oldState: EditorState, newState: EditorState, context: LayoutContext): Transaction | null {
  if (!transactions.some((tr) => tr.docChanged) || transactions.some((tr) => tr.getMeta(manualBreaksKey) || isHistoryTransaction(tr))) return null;
  const before = breakBlocks(oldState.doc, context), after = breakBlocks(newState.doc, context);
  if (after.every((block) => isManual(block.node) || before.some((old) => old.node === block.node))) return null;
  const mapping = new Mapping();
  for (const tr of transactions) mapping.appendMapping(tr.mapping);
  const composing = transactions.some((tr) => tr.getMeta("composition") !== undefined);
  // The whole document was replaced (a saved version was opened).
  if (before[0] && mapping.mapResult(before[0].pos + 1, 1).deletedAcross) return null;

  const tr = newState.tr;
  for (const block of [...after].reverse()) {
    if (isManual(block.node) || before.some((old) => old.node === block.node)) continue;
    const start = block.pos + 1, end = start + block.node.content.size, text = textOf(block.node);
    const inside = (at: number) => at >= start && at <= end;
    const sources = before.filter((old) => mapping.map(old.pos + 1, -1) <= end && mapping.map(old.pos + 1 + old.node.content.size, 1) >= start);
    const breaks = [...text].filter((char) => char === "\n").length;
    const edits: Edit[] = [];
    let surviving = 0, removed = false;
    for (const old of sources) {
      const shown = isManual(old.node) ? [] : lineEnds(old.layout);
      const own = [...textOf(old.node)].flatMap((char, index) => char === "\n" ? [{ from: index, to: index + 1 }] : []);
      for (const range of [...shown, ...own] as { from: number; to: number; kind?: string }[]) {
        const first = mapping.mapResult(old.pos + 1 + range.from, 1), last = mapping.mapResult(old.pos + 1 + range.to, -1);
        if (!first.deletedAfter || !last.deletedBefore) { if (!range.kind && inside(first.pos)) surviving++; continue; }
        if (isFlat(old.layout, range.from) || isManual(old.node)) continue;
        const left = mapping.map(old.pos + 1 + range.from, -1), right = mapping.map(old.pos + 1 + range.to, 1);
        // Text on both sides is still there, and no break is left between.
        if (!inside(left) || !inside(right) || !text.slice(0, left - start).trim() || !text.slice(right - start).trim()) continue;
        if (text.slice(left - start, right - start).includes("\n") || lineEnds(block.layout).some((item) => item.to > left - start && item.from < right - start)) continue;
        removed = true;
        // Only the break was deleted: the lines join one space apart.
        const only = left === right && !mapping.mapResult(old.pos + 1 + range.from, -1).deletedBefore && !mapping.mapResult(old.pos + 1 + range.to, 1).deletedAfter;
        if (only && /\S/.test(text[left - start - 1]) && /\S/.test(text[left - start])) edits.push({ from: left, to: left, text: " " });
      }
      if (!isManual(old.node)) for (const edit of manualBreakEdits(old.layout)) {
        const first = mapping.mapResult(old.pos + 1 + edit.from, 1), last = mapping.mapResult(old.pos + 1 + edit.to, -1);
        if (first.pos < last.pos && inside(first.pos) && inside(last.pos)) edits.push({ from: first.pos, to: last.pos, text: edit.text });
      }
    }
    const added = breaks > surviving;
    // While an input method is composing, the text it holds is left alone.
    if (!added && !sources.some((old) => isManual(old.node)) && (!removed || composing)) continue;
    for (const edit of edits.sort((a, b) => b.from - a.from)) replaceText(tr, edit, edit.from === edit.to ? sharedMarks(tr.doc, edit.from, edit.to) : tr.doc.resolve(edit.from).nodeAfter?.marks);
    tr.setNodeAttribute(block.pos, "manualBreaks", true);
  }
  return tr.docChanged ? tr.setMeta(manualBreaksKey, {} satisfies Meta) : null;
}

// Whether the browser put the cursor behind the space that ends an automatic
// line. In the document that is the start of the next line, so the end of the
// line is the place before that space.
function behindLineEnd(view: EditorView) {
  const selection = view.dom.ownerDocument.getSelection();
  const node = selection?.focusNode;
  if (!node || !selection.isCollapsed) return false;
  const isEnd = (element: Node | null) => element instanceof Element && element.classList.contains(LAYOUT_CLASS.lineEnd);
  if (node.nodeType === Node.TEXT_NODE) return isEnd(node.parentNode) && selection.focusOffset === (node as Text).length;
  return isEnd(node) ? selection.focusOffset > 0 : isEnd(node.childNodes[selection.focusOffset - 1] ?? null);
}

export function columnManualBreaks(context: (editor: Editor) => LayoutContext) {
  return Extension.create({
    name: "columnManualBreaks",
    priority: 1000,
    addProseMirrorPlugins() {
      const current = () => context(this.editor);
      return [new Plugin<number | null>({
        key: manualBreaksKey,
        state: {
          init: () => null,
          apply: (tr, value) => (tr.getMeta(manualBreaksKey) as Meta | undefined)?.undoable ?? (tr.docChanged || tr.selectionSet ? null : value),
        },
        appendTransaction: (transactions, oldState, newState) => followBreaks(transactions, oldState, newState, current()),
        props: {
          handleKeyDown(view, event) {
            const { key } = event;
            const { selection, doc } = view.state;
            // From the end of an automatic line to the start of the next one.
            if (key === "ArrowRight" && selection.empty && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey) {
              const { $from } = selection, next = $from.parentOffset + 1;
              const block = breakBlocks(doc, current()).find((item) => $from.depth && item.pos === $from.before());
              if (!block || isManual(block.node) || !lineEnds(block.layout).some((range) => range.to === next)) return false;
              view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, $from.pos + 1)).scrollIntoView());
              return true;
            }
            if (key === "Enter" ? event.altKey || event.shiftKey === (event.metaKey || event.ctrlKey) : key !== "Backspace" && key !== "Delete") return false;
            const tr = breakKeyEdit(view.state, key as BreakKey, current());
            if (!tr) return false;
            view.dispatch(tr);
            return true;
          },
          createSelectionBetween: (view, $anchor, $head) => !view.composing && $anchor.pos === $head.pos && $head.parentOffset && behindLineEnd(view)
            ? TextSelection.create(view.state.doc, $head.pos - 1) : null,
          handleDOMEvents: {
            // An input method about to replace a selection that holds a break:
            // the selection goes first, so the composed text is never redrawn.
            compositionstart(view) {
              const { selection, tr } = view.state;
              if (view.composing || selection.empty || !(selection instanceof TextSelection) || !selection.$from.sameParent(selection.$to)) return false;
              if (breakBlocks(view.state.doc, current()).some((block) => block.pos === selection.$from.before() && !isManual(block.node))) view.dispatch(tr.deleteSelection());
              return false;
            },
          },
        },
      })];
    },
  });
}
