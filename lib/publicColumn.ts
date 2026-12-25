// The column as visitors may see it. Review notes never leave the admin:
//  - [광고 검토]: only the note is removed, the text stays.
//  - [원장 확인]: body paragraphs, FAQ, 권하는/권하지 않는 경우, 주의사항, 요약
//    and 작성자 인사 holding it are left out; elsewhere only the note is removed.
// Applied once where published columns are read (lib/columnsRepo.ts), so every
// page, feed and structured data output gets the same cleaned column.
// Editing-only picture data (the uncropped original) is removed here as well.

import type { JSONContent } from "@tiptap/core";
import type { Column, ColumnFaq, ColumnFigureImage } from "@/content/types";
import { hiddenRanges, isWebHidden, withoutReviewMarkers } from "@/lib/columnTextLayout";

const MARKER = /\[(?:원장 확인|광고 검토)\]/;
// A caption inside an older body picture line lost its "]" (figureMarker).
const BROKEN_MARKER = /\s*\[(?:원장 확인|광고 검토)(?=\s*(?:\]\(|$)|\s{2})/g;

export function hasReviewMarker(value: string | undefined) {
  return !!value && MARKER.test(value);
}

function cleanText(value: string) {
  const prefix = /^(?:> |### )/.exec(value)?.[0] ?? "";
  let text = value.slice(prefix.length);
  if (MARKER.test(text)) text = withoutReviewMarkers(text);
  if (/\[(?:원장 확인|광고 검토)/.test(text)) text = text.replace(BROKEN_MARKER, "").replace(/\s+\]\(/g, "](");
  return prefix + text;
}

function cleanStrings<T>(value: T): T {
  if (typeof value === "string") return cleanText(value) as T;
  if (Array.isArray(value)) return value.map(cleanStrings) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cleanStrings(item)])) as T;
  return value;
}

const EDITING_ONLY = ["original", "crop"] as const satisfies (keyof ColumnFigureImage)[];
function withoutEditingData<T extends object>(figure: T): T {
  const next = { ...figure } as Record<string, unknown>;
  for (const key of EDITING_ONLY) delete next[key];
  return next as T;
}

const confirmed = (items: string[]) => items.filter((item) => !isWebHidden(item));

// Whether an FAQ is shown on the web. Kept in place (emptied) when it
// is not, so the other questions keep their #faq-N addresses.
export function isPublicFaq(faq: ColumnFaq) {
  return !faq.needsReview && !isWebHidden(faq.q) && !isWebHidden(faq.a) && !!withoutReviewMarkers(faq.q) && !!withoutReviewMarkers(faq.a);
}

function publicFaq(faq: ColumnFaq): ColumnFaq {
  if (!isPublicFaq(faq)) return { q: "", a: "", needsReview: true };
  return faq.summary && isWebHidden(faq.summary) ? { ...faq, summary: undefined, summaryNeedsReview: undefined } : faq;
}

// The summary, or when it still waits for the doctor, the first confirmed
// line of 핵심 요약 / 짧은 답.
function publicSummary(column: Column) {
  return [column.summary, ...column.keyPoints, ...(column.shortAnswer?.body ?? []), column.shortAnswer?.title ?? "", column.title]
    .find((line) => !isWebHidden(line) && withoutReviewMarkers(line)) ?? "";
}

const blockText = (node: JSONContent): string => (node.content ?? []).map((part) => part.type === "hardBreak" ? "\n" : part.text ?? "").join("");
const isTextblock = (node: JSONContent) => !!node.content?.length && node.content.every((part) => part.type === "text" || part.type === "hardBreak");

function publicNode(node: JSONContent, inSection: boolean): JSONContent | null {
  const { raw, originalData, data, ...attrs } = (node.attrs ?? {}) as Record<string, unknown>;
  void raw; void originalData;
  const clean: Record<string, unknown> = cleanStrings(attrs);
  if (node.type === "columnFaq") return null; // drawn from column.faqs
  if (data && typeof data === "object") clean.data = cleanStrings(node.type === "columnFigure" ? withoutEditingData(data) : data);
  const next: JSONContent = { ...node, ...(node.attrs ? { attrs: clean } : {}) };
  if (isTextblock(node)) {
    const text = blockText(node);
    if (!MARKER.test(text)) return next;
    if (inSection && node.type !== "sectionHeader" && isWebHidden(text)) return null;
    const hidden = hiddenRanges(text);
    let at = 0;
    next.content = node.content!.flatMap((part) => {
      const start = at;
      const value = part.type === "hardBreak" ? "\n" : part.text ?? "";
      at += value.length;
      const kept = cutRanges(value, start, hidden);
      if (!kept) return [];
      return [part.type === "hardBreak" ? part : { ...part, text: kept }];
    });
    return next;
  }
  if (node.content) {
    const inside = inSection || node.type === "columnSection";
    next.content = node.content.flatMap((child) => publicNode(child, inside) ?? []);
    // A list or quote whose every line waits for the doctor.
    if (node.content.length && !next.content.length && ["bulletList", "orderedList", "listItem", "blockquote"].includes(node.type ?? "")) return null;
  }
  return next;
}

// One run of a text block (starting at `start`) without the hidden ranges.
function cutRanges(value: string, start: number, ranges: { from: number; to: number }[]) {
  let kept = "", cursor = 0;
  for (const range of ranges) {
    const from = Math.max(cursor, range.from - start), to = Math.min(value.length, range.to - start);
    if (to <= cursor || from >= value.length) continue;
    kept += value.slice(cursor, from);
    cursor = to;
  }
  return kept + value.slice(cursor);
}

export function publicColumn(column: Column): Column {
  const { editorDoc, reviewNotes, ...source } = column;
  void reviewNotes;
  const result: Column = cleanStrings({
    ...source,
    summary: publicSummary(column),
    // A search title with a note is replaced by the automatic one.
    metaTitle: column.metaTitle && /\[(?:원장 확인|광고 검토)/.test(column.metaTitle) ? undefined : column.metaTitle,
    authorGreeting: column.authorGreeting && isWebHidden(column.authorGreeting) ? undefined : column.authorGreeting,
    judgement: { recommend: confirmed(column.judgement.recommend), notRecommend: confirmed(column.judgement.notRecommend) },
    precautions: confirmed(column.precautions),
    faqs: column.faqs.map(publicFaq),
    sections: column.sections.map((section) => {
      if (section.kind === "image") return withoutEditingData(section);
      const { clauseBreaks, lineGroups, ...rest } = section as typeof section & { lineGroups?: unknown };
      void clauseBreaks; void lineGroups; // saved for the admin only
      const kept = section.body.flatMap((line, index) => isWebHidden(line) ? [] : [index]);
      return {
        ...rest,
        ...(rest.lead !== undefined && isWebHidden(rest.lead) ? { lead: undefined, leadStyle: undefined } : {}),
        body: kept.map((index) => section.body[index]),
        ...(rest.bodyStyles ? { bodyStyles: kept.map((index) => rest.bodyStyles![index] ?? null) } : {}),
        ...(rest.inlineFigures ? { inlineFigures: rest.inlineFigures.map(withoutEditingData) } : {}),
        ...(rest.figure?.kind === "image" ? { figure: withoutEditingData(rest.figure) } : {}),
      };
    }),
  });
  if (editorDoc) result.editorDoc = publicNode(editorDoc, false) ?? undefined;
  return result;
}
