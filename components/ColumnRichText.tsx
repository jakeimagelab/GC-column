import { Fragment, type ReactNode } from "react";
import type { JSONContent } from "@tiptap/core";
import { BREAK_CLASS, LAYOUT_CLASS, type LayoutBlock, type TextLayout } from "@/lib/columnTextLayout";
import { safeHref } from "@/lib/columnEditorDoc";
import page from "@/app/column/[slug]/page.module.css";
import highlight from "@/components/motion/HighlightedText.module.css";

// One text block of the column (title, paragraph, lead, …) drawn from its
// editor document content and the shared layout (lib/columnTextLayout.ts).
// The editor canvas shows the same content with the same layout applied as
// ProseMirror decorations, so this renders the DOM ProseMirror renders: marks
// as the outer elements (adjacent text in the same mark shares one element),
// and every run of text with the same layout in one span carrying all of its
// layout classes. Line breaks therefore fall in the same places on both.

type Mark = NonNullable<JSONContent["marks"]>[number];
type Char = { value: string; marks: Mark[]; classes: string[]; hidden?: string; breakClass?: string; spaced?: boolean };

// The editor schema's mark order (outermost first): see columnExtensions().
export const MARK_ORDER = ["link", "bold", "italic", "strike", "underline", "highlight", "accent", "leadEmphasis", "code"];

function markElement(mark: Mark, children: ReactNode, key: string): ReactNode {
  switch (mark.type) {
    case "bold": return <strong key={key}>{children}</strong>;
    case "highlight": return <mark key={key} className="key">{children}</mark>;
    case "italic": return <em key={key}>{children}</em>;
    case "underline": return <u key={key} className={page.editorUnderline}>{children}</u>;
    case "strike": return <s key={key}>{children}</s>;
    case "code": return <code key={key}>{children}</code>;
    case "accent": return <span key={key} data-accent="" className={page.editorAccent}>{children}</span>;
    case "leadEmphasis": return <span key={key} data-lead-emphasis="" className={page.editorLeadEmphasis}>{children}</span>;
    case "link": { const href = safeHref(mark.attrs?.href); return href ? <a key={key} href={href}>{children}</a> : <Fragment key={key}>{children}</Fragment>; }
    default: return <Fragment key={key}>{children}</Fragment>;
  }
}

const markId = (mark: Mark | undefined) => mark ? `${mark.type}:${mark.attrs?.href ?? ""}` : "";

// Plain text of a block (a hard line break is one "\n") and its highlighted
// (형광펜) offsets: the input of the shared layout.
export function layoutBlock(node: JSONContent | undefined): LayoutBlock {
  let text = "";
  const marked: number[] = [];
  for (const part of node?.content ?? []) {
    if (part.type === "hardBreak") { text += "\n"; continue; }
    if (part.type !== "text" || !part.text) continue;
    if (part.marks?.some((mark) => mark.type === "highlight")) for (let i = 0; i < part.text.length; i++) marked.push(text.length + i);
    text += part.text;
  }
  return { text, marked, manual: node?.attrs?.manualBreaks === true };
}

function characters(node: JSONContent, layout?: TextLayout): Char[] {
  const chars: Char[] = [];
  for (const part of node.content ?? []) {
    const marks = [...(part.marks ?? [])].sort((a, b) => MARK_ORDER.indexOf(a.type) - MARK_ORDER.indexOf(b.type));
    if (part.type === "hardBreak") chars.push({ value: "\n", marks, classes: [] });
    else if (part.type === "text") for (let i = 0; i < (part.text ?? "").length; i++) chars.push({ value: part.text![i], marks, classes: [] });
  }
  for (const range of layout?.ranges ?? []) {
    for (let i = range.from; i < range.to && i < chars.length; i++) {
      if (range.kind === "hide") chars[i].hidden = i === range.from ? range.label ?? "" : "";
      else if (chars[i].value !== "\n") chars[i].classes.push(LAYOUT_CLASS[range.kind]);
    }
  }
  for (const item of layout?.breaks ?? []) {
    const char = chars[item.at];
    if (char?.value !== "\n") continue;
    char.breakClass = BREAK_CLASS[item.kind];
    char.spaced = item.kind !== "hard";
  }
  return chars;
}

type Segment = { marks: Mark[]; node: ReactNode };

function segments(chars: Char[], showReview: boolean): Segment[] {
  const result: Segment[] = [];
  const signature = (char: Char) => `${char.marks.map(markId).join("|")}#${[...new Set(char.classes)].sort().join(" ")}`;
  for (let start = 0; start < chars.length;) {
    const char = chars[start];
    if (char.hidden !== undefined) {
      if (showReview && char.hidden) result.push({ marks: [], node: <span className={highlight.reviewBadge}>{char.hidden}</span> });
      start++;
      continue;
    }
    if (char.value === "\n") {
      if (char.spaced) result.push({ marks: char.marks, node: " " });
      result.push({ marks: char.marks, node: <br className={char.breakClass} /> });
      start++;
      continue;
    }
    let end = start + 1;
    while (end < chars.length && chars[end].value !== "\n" && chars[end].hidden === undefined && signature(chars[end]) === signature(char)) end++;
    const text = chars.slice(start, end).map((item) => item.value).join("");
    const classes = [...new Set(char.classes)].sort().join(" ");
    result.push({ marks: char.marks, node: classes ? <span className={classes}>{text}</span> : text });
    start = end;
  }
  return result;
}

function nest(items: Segment[], depth: number, prefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  for (let start = 0; start < items.length;) {
    const mark = items[start].marks[depth];
    let end = start + 1;
    while (end < items.length && markId(items[end].marks[depth]) === markId(mark)) end++;
    const key = `${prefix}-${start}`;
    if (mark) nodes.push(markElement(mark, nest(items.slice(start, end), depth + 1, key), key));
    else for (let index = start; index < end; index++) nodes.push(<Fragment key={`${prefix}-${index}`}>{items[index].node}</Fragment>);
    start = end;
  }
  return nodes;
}

export function ColumnRichText({ node, layout, showReview = false }: { node: JSONContent | undefined; layout?: TextLayout; showReview?: boolean }) {
  if (!node?.content?.length) return null;
  return <>{nest(segments(characters(node, layout), showReview), 0, "c")}</>;
}
