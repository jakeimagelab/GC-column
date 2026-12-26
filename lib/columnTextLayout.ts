// Text layout shared by the public column page and the editor canvas.
//
// Both draw a text block (title, paragraph, lead, …) from the same plain text
// (a hard line break counts as one "\n" character) and apply the same layout
// ranges: the public page renders them as spans, the editor as ProseMirror
// decorations. Line breaks, no-break groups, the highlighted key sentence and
// hidden review markers are therefore decided in one place only.

import { titleLines } from "@/lib/titleLines";
import { computeLineGroups } from "@/lib/lineBreakGroups";
import { columnSentences, normalizedSentence } from "@/lib/columnWebzine";
import { isWebHidden } from "@/lib/sectionText";

export { isWebHidden, withoutReviewMarkers } from "@/lib/sectionText";

export type LayoutKind =
  | "hide" // review marker (with the space before it): not on the public page
  | "key" // the section's highlighted sentence (형광펜)
  | "bold" // another confirmed key sentence
  | "nb" // a no-break group (white-space: nowrap)
  | "lineEnd" // a forced line break after this range (title phrase lines)
  | "trail" // spaces at the end of a line: they take no room
  | "name"; // a treatment name in the short answer's conclusion
export type LayoutRange = { from: number; to: number; kind: LayoutKind; label?: string };
// What a hard line break does: always break, break only from 768px up
// (mid-sentence), or never break (the conclusion sentence reads as one line).
export type BreakKind = "hard" | "soft" | "flat";
export type TextLayout = { ranges: LayoutRange[]; breaks: { at: number; kind: BreakKind }[]; verdict?: boolean };
// manual: the editor set this block's line breaks by hand (manualBreaks), so
// the automatic ones (title phrase lines, the one-line conclusion) are off.
export type LayoutBlock = { text: string; marked: number[]; manual?: boolean };

// Class names used by both renderers (see page.module.css).
export const LAYOUT_CLASS: Record<LayoutKind, string> = { hide: "rv", key: "key", bold: "kb", nb: "nb", lineEnd: "le", trail: "ts", name: "vn" };
export const BREAK_CLASS: Record<BreakKind, string | undefined> = { hard: undefined, soft: "br-body", flat: "br-flat" };

const REVIEW = /\s*\[(원장 확인|광고 검토)\]/g;
const SENTENCE_END = /[.!?。！？][)\]）”’"'」』]*$/;

// Text blocks the public page leaves out: empty ones, and in a numbered
// section the paragraphs still waiting for the doctor's confirmation. The
// editor keeps them (marked as not shown on the web).
export function hiddenOnWeb(type: string, text: string, parent: string) {
  if (type === "columnTitle" || type === "sectionHeader") return false;
  if (!text.replace(REVIEW, "").trim()) return true;
  return parent === "columnSection" && isWebHidden(text);
}

// Review markers are dropped from the public text together with the space
// before them (or after them at the very start).
export function hiddenRanges(text: string): LayoutRange[] {
  const ranges: LayoutRange[] = [];
  for (const match of text.matchAll(REVIEW)) {
    const from = match.index;
    let to = from + match[0].length;
    if (!text.slice(0, from).trim()) while (to < text.length && /[ \t]/.test(text[to])) to++;
    ranges.push({ from, to, kind: "hide", label: match[1] });
  }
  return ranges;
}

// The text as the public page shows it, with a map back to the original.
function project(text: string, hidden: LayoutRange[]) {
  const map: number[] = [];
  let visible = "";
  let next = 0;
  for (let index = 0; index < text.length; index++) {
    while (next < hidden.length && hidden[next].to <= index) next++;
    if (next < hidden.length && hidden[next].from <= index && index < hidden[next].to) continue;
    map.push(index);
    visible += text[index];
  }
  map.push(text.length);
  return { visible, map };
}

function mapped(map: number[], from: number, to: number, kind: LayoutKind): LayoutRange | null {
  if (to <= from) return null;
  return { from: map[from], to: map[to - 1] + 1, kind };
}

function lineStarts(text: string) {
  const lines: { start: number; text: string }[] = [];
  let start = 0;
  for (const line of text.split("\n")) {
    lines.push({ start, text: line });
    start += line.length + 1;
  }
  return lines;
}

// Spaces before a line break or at the very end. They never show, so they must
// not count when the browser balances the lines (titles, summary, headings).
function trailingSpaces(visible: string, map: number[]) {
  return [...visible.matchAll(/[ \t]+(?=\n|$)/g)].flatMap((match) => mapped(map, match.index, match.index + match[0].length, "trail") ?? []);
}

// Phrase lines that each start on a new line, wrapping only between their
// no-break chunks (lib/titleLines.ts).
export function titleLayout({ text, manual }: Pick<LayoutBlock, "text" | "manual">, key = false): TextLayout {
  const hidden = hiddenRanges(text);
  const { visible, map } = project(text, hidden);
  const ranges: LayoutRange[] = [...hidden, ...trailingSpaces(visible, map)];
  const lines = titleLines(visible, manual);
  let offset = 0;
  lines.forEach((line, index) => {
    for (const chunk of line.chunks) {
      const range = mapped(map, offset, offset + chunk.text.length, "nb");
      if (range) ranges.push(range);
      offset += chunk.text.length + chunk.sep.length;
    }
    // The separator after a phrase line ends that line, unless it already
    // holds a hard line break.
    if (index < lines.length - 1 && line.sep && !line.sep.includes("\n")) {
      const range = mapped(map, offset, offset + line.sep.length, "lineEnd");
      if (range) ranges.push(range, { ...range, kind: "trail" });
    }
    offset += line.sep.length;
  });
  if (key && visible.trim()) ranges.push({ from: 0, to: text.length, kind: "key" });
  return { ranges, breaks: breaksOf(text, "hard") };
}

// What a block's automatic breaks are in its text once it goes manual: a title
// phrase line ends in a real line break, an unseen break becomes the space it
// is shown as. Nothing moves on screen.
export function manualBreakEdits(layout: TextLayout): { from: number; to: number; text: "\n" | " " }[] {
  return [
    ...layout.ranges.flatMap(({ from, to, kind }) => kind === "lineEnd" ? [{ from, to, text: "\n" as const }] : []),
    ...layout.breaks.flatMap(({ at, kind }) => kind === "flat" ? [{ from: at, to: at + 1, text: " " as const }] : []),
  ].sort((a, b) => a.from - b.from);
}

const bodyBreak = (previous: string): BreakKind => SENTENCE_END.test(previous) ? "hard" : "soft";

function breaksOf(text: string, kind: BreakKind | ((previousLine: string) => BreakKind)) {
  const lines = lineStarts(text);
  return lines.slice(1).map((line, index) => ({
    at: line.start - 1,
    kind: typeof kind === "function" ? kind(lines[index].text.replace(REVIEW, "")) : kind,
  }));
}

// Body text: author line breaks (mid-sentence ones only from 768px up),
// no-break groups per sentence, the highlighted sentence and other key
// sentences in bold.
export function bodyLayout(text: string, options: { highlight?: { from: number; to: number }; boldKeys?: string[]; breaks?: "soft" | "hard"; groups?: boolean } = {}): TextLayout {
  const hidden = hiddenRanges(text);
  const { visible, map } = project(text, hidden);
  const ranges: LayoutRange[] = [...hidden, ...(options.breaks === "hard" ? trailingSpaces(visible, map) : [])];
  if (options.highlight && options.highlight.to > options.highlight.from) ranges.push({ ...options.highlight, kind: "key" });
  const boldKeys = options.boldKeys ?? [];
  for (const line of lineStarts(visible)) {
    for (const sentence of sentencesOf(line.text)) {
      const from = line.start + sentence.start, to = line.start + sentence.end;
      if (options.groups !== false) {
        let cursor = sentence.start;
        for (const group of computeLineGroups(line.text.slice(sentence.start, sentence.end))) {
          const at = line.text.indexOf(group.text, cursor);
          if (at < 0) break;
          cursor = at + group.text.length;
          if (group.glued && group.text) { const range = mapped(map, line.start + at, line.start + cursor, "nb"); if (range) ranges.push(range); }
        }
      }
      const original = mapped(map, from, to, "bold");
      if (original && boldKeys.includes(sentence.text) && !(options.highlight && options.highlight.from <= original.from && original.to <= options.highlight.to)) ranges.push(original);
    }
  }
  return { ranges, breaks: breaksOf(text, options.breaks === "hard" ? "hard" : bodyBreak) };
}

// Sentence ranges over one line of plain text (columnSentences parses
// **/== markup, which plain text no longer holds).
function sentencesOf(line: string) {
  return columnSentences(line.replace(/\*\*|==/g, (marker) => marker === "**" ? "\u2217\u2217" : "\u2550\u2550")).map((sentence) => {
    let end = sentence.end;
    while (end > sentence.start && /\s/.test(line[end - 1])) end--;
    return { ...sentence, end };
  });
}

// The section's highlighted sentence: a confirmed key sentence first, else
// the first sentence holding highlighted (형광펜) text. Offsets are in the
// block's own text.
export function sectionHighlight(blocks: (LayoutBlock | null)[], keys: string[]) {
  const visible = blocks.map((block) => block ? sentenceList(block) : []);
  for (const [index, list] of visible.entries()) {
    const match = list.find(({ text }) => keys.includes(text));
    if (match) return { block: index, from: match.from, to: match.to, sentence: match.text };
  }
  for (const [index, list] of visible.entries()) {
    const marked = blocks[index]?.marked ?? [];
    const match = list.find(({ from, to }) => marked.some((offset) => from <= offset && offset < to));
    if (match) return { block: index, from: match.from, to: match.to, sentence: match.text };
  }
}

function sentenceList(block: LayoutBlock) {
  const hidden = hiddenRanges(block.text);
  const { visible, map } = project(block.text, hidden);
  return lineStarts(visible).flatMap((line) => sentencesOf(line.text).map((sentence) => ({
    text: normalizedSentence(sentence.text),
    from: map[line.start + sentence.start],
    to: map[line.start + sentence.end - 1] + 1,
  })));
}

// Layout of every text block of one section (lead, paragraphs, quotes).
export function sectionLayouts(blocks: ({ type: string } & LayoutBlock)[], keys: string[]): (TextLayout | undefined)[] {
  const emphasis = blocks.map((block) => ["lead", "paragraph", "pullQuote"].includes(block.type) && !hiddenOnWeb(block.type, block.text, "columnSection") ? block : null);
  const chosen = sectionHighlight(emphasis, keys);
  return blocks.map((block, index) => {
    if (!emphasis[index]) return block.type === "heading" ? { ranges: hiddenRanges(block.text), breaks: breaksOf(block.text, "hard") } : undefined;
    const highlight = chosen?.block === index ? { from: chosen.from, to: chosen.to } : undefined;
    return bodyLayout(block.text, { highlight, boldKeys: keys, breaks: block.type === "pullQuote" ? "hard" : "soft" });
  });
}

// The short answer: title, paragraphs (the last one is the conclusion,
// unless it holds the highlighted sentence: one line, until its breaks are set
// by hand) and the key sentence list.
export function answerLayouts(title: LayoutBlock, paragraphs: LayoutBlock[], keys: string[], verdictNames: string[]) {
  const visible = paragraphs.map((block) => block.text.replace(REVIEW, "").trim() ? block : null);
  const chosen = sectionHighlight(visible, keys);
  const titleKey = !chosen && keys.includes(normalizedSentence(title.text));
  const last = visible.reduce((found, block, index) => block ? index : found, -1);
  return {
    title: titleLayout(title, titleKey),
    keyListHighlight: !chosen && !titleKey,
    paragraphs: paragraphs.map((block, index): TextLayout => {
      if (index === last && chosen?.block !== index) {
        const ranges: LayoutRange[] = hiddenRanges(block.text);
        const names = [...new Set(verdictNames)].sort((a, b) => b.length - a.length);
        for (let at = 0; at < block.text.length;) {
          const name = names.find((value) => block.text.startsWith(value, at));
          if (name) { ranges.push({ from: at, to: at + name.length, kind: "name" }); at += name.length; } else at++;
        }
        return { ranges, breaks: breaksOf(block.text, block.manual ? bodyBreak : "flat"), verdict: true };
      }
      const highlight = chosen?.block === index ? { from: chosen.from, to: chosen.to } : undefined;
      return bodyLayout(block.text, { highlight, boldKeys: keys });
    }),
  };
}

// Hidden markers and spaces at line ends only (summary points, notes, headings).
export function plainLayout(text: string): TextLayout {
  const hidden = hiddenRanges(text);
  const { visible, map } = project(text, hidden);
  return { ranges: [...hidden, ...trailingSpaces(visible, map)], breaks: breaksOf(text, "hard") };
}
