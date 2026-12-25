// What stands between a column and publishing, decided in one place: the
// publish window (app/admin/ColumnEditor.tsx) lists these, and saveColumn
// (app/admin/columnActions.ts) refuses to publish while a "block" remains.
//
//  - block: 제목·짧은 답·본문이 빈 글, 내용을 채워야 하는 자리 표시([핵심 답변 …],
//    [원장 확인: …], 그 밖의 대괄호 자리), and anything that would leave the
//    published address at 404 (isPublishable, content/columns.ts).
//  - warn: a plain [원장 확인] or [광고 검토]. lib/publicColumn.ts keeps these off
//    the web; `note` says what readers get instead.

import type { JSONContent } from "@tiptap/core";
import type { Column, ColumnFaq, ColumnFigureImage } from "@/content/types";
import { containsPlaceholder, isPublishable } from "@/content/columns";
import { koreanDate, normalizeForPublication } from "@/lib/adminColumns";
import { columnToEditorDoc, editorDocToColumn, inlineText, refreshSourceText } from "@/lib/columnEditorDoc";
import { hiddenOnWeb, isWebHidden, withoutReviewMarkers } from "@/lib/columnTextLayout";
import { isColumnHeadingGroup } from "@/lib/columnWebzine";
import { isPublicFaq } from "@/lib/publicColumn";
import { sectionTextState } from "@/lib/sectionText";
import { automaticColumnSeo } from "@/lib/seo";

export type ColumnPublishIssue = {
  level: "block" | "warn";
  category: string;
  title: string;
  /** Where it is (01 섹션 · "…"). */
  sub?: string;
  /** What happens on the web when it is published like this. */
  note?: string;
  /** "jump": a place in the document; the others open a settings field. */
  action: "jump" | "input" | "seo";
  /** Child indexes from the document root, and a text range inside that block. */
  path?: number[];
  range?: [number, number];
  field?: string;
  label?: string;
};

export const PUBLISH_CATEGORIES = ["제목", "짧은 답", "본문", "자리 표시", "FAQ"] as const;

const NOTE = {
  paragraph: "이 문단은 웹에 나오지 않아요",
  faq: "이 질문은 웹에 나오지 않아요",
  item: "이 항목은 웹에 나오지 않아요",
  text: "글은 그대로 나가고 표시만 숨겨져요",
  closed: "이대로 발행하면 글이 열리지 않아요",
} as const;

type Marker = { text: string; from: number; to: number; level: "block" | "warn" };

// The bracketed notes in a text. "[원장 확인]" and "[광고 검토]" may stay; a note
// with an explanation, and a bracket standing where a word would (the test of
// containsPlaceholder), still has to be written out.
export function reviewMarkers(text: string): Marker[] {
  const markers: Marker[] = [];
  for (const match of text.matchAll(/\[[^\]]+\]/g)) {
    const from = match.index, value = match[0];
    const at = { text: value.replace(/\s+/g, " "), from, to: from + value.length };
    if (value === "[원장 확인]" || value === "[광고 검토]") markers.push({ ...at, level: "warn" });
    else if (/^\[(?:원장 확인|광고 검토|핵심 답변)/.test(value) || /(?:^|\s)$/.test(text.slice(0, from).replace(/\[(?:원장 확인|광고 검토)\]/g, ""))) markers.push({ ...at, level: "block" });
  }
  if (containsPlaceholder(text) && !markers.some((marker) => marker.level === "block")) markers.push({ text: "[ ]", from: 0, to: text.length, level: "block" });
  return markers;
}

const flat = (value: string, length = 28) => { const text = value.replace(/\s+/g, " ").trim(); return text.length > length ? `${text.slice(0, length)}…` : text; };
const particle = (word: string) => { const code = word.charCodeAt(word.length - 1) - 0xac00; return code >= 0 && code <= 11171 && code % 28 ? "이" : "가"; };
const strings = (value: unknown): string[] => typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];

const otherFields: Partial<Record<keyof Column, string>> = { photo: "대표 사진 설명", video: "대표 영상 제목·대본", faqTitle: "FAQ 제목", readNext: "이어 읽을 글", reviewNotes: "검토 메모", references: "참고 자료", keywords: "키워드", ogImageAlt: "공유 이미지 설명", author: "작성자" };

export function columnPublishIssues(value: Column, document: JSONContent = columnToEditorDoc(value)): ColumnPublishIssue[] {
  const issues: ColumnPublishIssue[] = [];
  const doc = refreshSourceText(document);
  const storesDoc = !!value.editorDoc;
  // The document is the article: judge the text that saving takes from it.
  const column = editorDocToColumn(doc, value);
  column.metaDescription = automaticColumnSeo(column).description;
  const published = normalizeForPublication(column, koreanDate());
  const nodes = doc.content ?? [];
  const find = (type: string) => nodes.findIndex((node) => node.type === type);
  const visible = (text: string | undefined) => !!text && !!withoutReviewMarkers(text);

  // 1. 비어 있는 글
  const titleAt = Math.max(0, find("columnTitle"));
  if (!visible(column.title)) issues.push({ level: "block", category: "제목", title: "제목이 비어 있어요", action: "jump", path: [titleAt] });
  if (!visible(column.shortAnswer?.title) || !column.shortAnswer?.body.some(visible)) {
    const at = find("shortAnswerBox");
    issues.push({ level: "block", category: "짧은 답", title: "짧은 답이 비어 있어요", action: "jump", path: at < 0 ? [titleAt] : [at, 0] });
  }
  const hasBody = nodes.some((node) => node.type === "columnSection" && node.content?.some((child) => child.type !== "sectionHeader" && inlineText(child.content ?? []).trim()));
  if (!hasBody) issues.push({ level: "block", category: "본문", title: "본문이 비어 있어요", action: "jump", path: [Math.max(0, nodes.findLastIndex((node) => node.type === "columnSection"))] });

  // 2. 본문 순서대로: 자리 표시, 열리지 않는 섹션과 그림, FAQ
  const markerIssues = (text: string, at: Pick<ColumnPublishIssue, "path" | "sub">, where: string, note: string, ranged: boolean) => {
    const seen = new Set<string>();
    for (const marker of reviewMarkers(text)) {
      if (!ranged && seen.has(marker.text)) continue;
      seen.add(marker.text);
      issues.push({ level: marker.level, category: "자리 표시", title: `${where}에 ${marker.text} 표시가 남아 있어요`, action: "jump", ...at,
        ...(ranged ? { range: [marker.from, marker.to] as [number, number] } : {}), ...(marker.level === "warn" ? { note } : {}) });
    }
  };
  const visit = (node: JSONContent, path: number[], place: string, section: boolean): void => {
    const parts = node.content ?? [];
    if (parts.length && parts.every((part) => part.type === "text" || part.type === "hardBreak")) {
      const text = inlineText(parts);
      const hidden = section && isWebHidden(text) && hiddenOnWeb(node.type!, text, "columnSection");
      const before = issues.length;
      markerIssues(text, { path, sub: `${place} · "${flat(text.replace(/\[[^\]]+\]/g, "")) || flat(text)}"` }, node.type === "columnTitle" ? "제목" : "본문", hidden ? NOTE.paragraph : NOTE.text, true);
      // Emphasis splits a text into runs, and each run is tested by itself.
      if (storesDoc && containsPlaceholder(node) && !issues.slice(before).some((issue) => issue.level === "block")) issues.push({ level: "block", category: "자리 표시", title: "본문에 대괄호([ ]) 표시가 남아 있어요", sub: `${place} · "${flat(text)}"`, note: NOTE.closed, action: "jump", path });
      return;
    }
    const data = node.attrs?.data;
    if (data && node.type !== "columnFaq") markerIssues(strings(data).join("\n"), { path, sub: place }, node.type === "columnFigure" ? "그림" : node.type === "comparisonTable" ? "표" : "카드", NOTE.text, false);
    const labels = [node.attrs?.en, node.attrs?.eyebrow].filter((label): label is string => typeof label === "string");
    if (labels.length) markerIssues(labels.join("\n"), { path, sub: place }, "라벨", NOTE.text, false);
    parts.forEach((part, index) => visit(part, [...path, index], place, section));
  };

  const articles = published.sections.filter((section) => section.kind !== "image");
  let block = 0, number = 0, faqNo = 0;
  let publicFaqs = 0, emptyFaq = false;
  nodes.forEach((node, index) => {
    const path = [index];
    if (node.type === "columnFaq") {
      faqNo++;
      const issue = faqIssue(node.attrs?.data as ColumnFaq);
      if (issue) issues.push({ ...issue, category: "FAQ", sub: `FAQ ${faqNo}`, action: "jump", path });
      if (issue?.level === "block") emptyFaq = true;
      if (isPublicFaq(node.attrs?.data as ColumnFaq)) publicFaqs++;
      return;
    }
    if (node.type === "columnSection") {
      number++;
      const place = `${String(number).padStart(2, "0")} 섹션`;
      const section = published.sections[block++];
      const header = Math.max(0, (node.content ?? []).findIndex((child) => child.type === "sectionHeader"));
      if (section && section.kind !== "image") {
        if (!section.heading.trim()) issues.push({ level: "block", category: "본문", title: "소제목이 비어 있어요", sub: place, note: NOTE.closed, action: "jump", path: [index, header] });
        const next = articles[articles.indexOf(section) + 1];
        const text = sectionTextState(section);
        if (hasBody && text !== "readable" && !isColumnHeadingGroup(section, next)) {
          issues.push({ level: "block", category: "본문", title: text === "waiting" ? "이 섹션의 문단이 모두 [원장 확인]이에요" : "이 섹션에 본문 문단이 없어요", sub: `${place} · "${flat(section.heading) || "소제목 없음"}"`, note: `${NOTE.closed}. 문단이 하나는 있어야 해요`, action: "jump", path: [index, header] });
        }
      }
      visit(node, path, place, true);
      return;
    }
    if (node.type === "columnFigure") {
      block++;
      const figure = node.attrs?.data as ColumnFigureImage;
      const missing = !figure.src?.trim() ? "그림 파일" : !figure.caption?.trim() ? "그림 설명" : !figure.alt?.trim() ? "그림 대체텍스트" : "";
      if (missing) issues.push({ level: "block", category: "본문", title: `${missing}${particle(missing)} 비어 있어요`, sub: "섹션 밖 그림", note: NOTE.closed, action: "jump", path });
      visit(node, path, "섹션 밖 그림", false);
      return;
    }
    visit(node, path, node.type === "columnTitle" ? "제목" : node.type === "shortAnswerBox" ? "짧은 답" : "핵심 요약", false);
  });
  if (!publicFaqs && !emptyFaq) {
    issues.push({ level: "block", category: "FAQ", title: faqNo ? "원장 확인이 끝난 FAQ가 하나도 없어요" : "FAQ가 없어요", note: "확인이 끝난 FAQ가 하나는 있어야 발행할 수 있어요", action: "jump", path: faqNo ? [find("columnFaq")] : [nodes.length] });
  }

  // 3. 설정 칸
  const fields: [string, string, string[], ColumnPublishIssue["action"], string][] = [
    ["summary", "칼럼 요약", [column.summary], "input", "이 요약 대신 핵심 요약이나 짧은 답의 첫 줄이 쓰여요"],
    ["judgement.recommend", "권하는 경우", column.judgement.recommend, "input", NOTE.item],
    ["judgement.notRecommend", "권하지 않는 경우", column.judgement.notRecommend, "input", NOTE.item],
    ["precautions", "주의사항", column.precautions, "input", NOTE.item],
    ["authorGreeting", "작성자 인사", [column.authorGreeting ?? ""], "input", "작성자 인사는 웹에 나오지 않아요"],
    ["metaTitle", "검색 제목", [column.metaTitle ?? ""], "seo", "검색 제목은 자동 제목으로 나가요"],
  ];
  for (const [field, name, items, action, hiddenNote] of fields) {
    for (const item of items) for (const marker of reviewMarkers(item)) {
      issues.push({ level: marker.level, category: "자리 표시", title: `${name}에 ${marker.text} 표시가 남아 있어요`, sub: `설정 · "${flat(item.replace(/\[[^\]]+\]/g, "")) || flat(item)}"`, action, field, label: "입력",
        ...(marker.level === "warn" ? { note: isWebHidden(item) || field === "metaTitle" ? hiddenNote : NOTE.text } : {}) });
    }
  }
  if (!column.summary.trim()) issues.push(published.summary.trim()
    ? { level: "warn", category: "요약", title: "칼럼 요약이 비어 있어요", sub: "설정", note: "핵심 요약이나 짧은 답의 첫 줄이 대신 쓰여요", action: "input", field: "summary", label: "입력" }
    : { level: "block", category: "요약", title: "칼럼 요약이 비어 있어요", sub: "설정", note: NOTE.closed, action: "input", field: "summary", label: "입력" });

  // 4. The page's own test has the last word: nothing that would answer 404
  // passes, whatever the reason.
  for (const [key, name] of Object.entries(otherFields) as [keyof Column, string][]) {
    if (containsPlaceholder(published[key])) issues.push({ level: "block", category: "자리 표시", title: `${name}에 대괄호([ ]) 표시가 남아 있어요`, sub: "설정", note: NOTE.closed, action: "input", field: key === "video" ? "video" : undefined, label: "설정" });
  }
  if (!issues.some((issue) => issue.level === "block") && !isPublishable(storesDoc ? { ...published, editorDoc: doc } : published)) {
    issues.push({ level: "block", category: "본문", title: "웹에서 열리지 않는 글이에요", sub: "빈 칸이나 대괄호([ ]) 표시, 날짜를 확인해 주세요", note: NOTE.closed, action: "jump", path: [titleAt] });
  }
  return issues.map((issue) => issue.level === "block" && !issue.note && issue.category === "자리 표시" ? { ...issue, note: "내용을 채우거나 지워야 발행할 수 있어요" } : issue);
}

// One line per FAQ, the most serious reason first.
function faqIssue(faq: ColumnFaq): Pick<ColumnPublishIssue, "level" | "title" | "note"> | undefined {
  const q = faq.q ?? "", a = faq.a ?? "", summary = faq.summary ?? "";
  const markers = [q, a, summary].flatMap(reviewMarkers);
  const waiting = !!faq.needsReview || isWebHidden(q) || isWebHidden(a);
  const open = markers.find((marker) => marker.level === "block");
  if (open) return { level: "block", title: `FAQ에 ${open.text} 표시가 남아 있어요` };
  const empty = !withoutReviewMarkers(a) ? "FAQ 답변이 비어 있어요" : !withoutReviewMarkers(q) ? "FAQ 질문이 비어 있어요" : "";
  if (empty) {
    // An FAQ left blank altogether is dropped when publishing.
    const dropped = !q.trim() && !a.trim() && !summary.trim();
    // A lone note counts as an answer for the page's test, and is hidden.
    const closes = !faq.needsReview && (!q.trim() || !a.trim()) && !dropped;
    return closes ? { level: "block", title: empty, note: NOTE.closed } : { level: "warn", title: empty, note: NOTE.faq };
  }
  if (waiting) return { level: "warn", title: "FAQ 답변 원장 확인이 남아 있어요", note: NOTE.faq };
  if (faq.summaryNeedsReview || isWebHidden(summary)) return { level: "warn", title: "FAQ 요약 원장 확인이 남아 있어요", note: isWebHidden(summary) ? "이 요약은 웹에 나오지 않아요" : NOTE.text };
  if (markers.length) return { level: "warn", title: "FAQ에 [광고 검토] 표시가 남아 있어요", note: NOTE.text };
}
