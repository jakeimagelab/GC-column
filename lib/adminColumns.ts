import type { Column, ColumnArticleSection } from "@/content/types";
import { containsPlaceholder, isPublishable } from "@/content/columns";
import { getTreatment } from "@/content/treatments";
import { findAdRuleWarnings } from "@/lib/adRules";
import { stripMotionMarkup } from "@/lib/motion";
import { confirmedKeySentences, resolveInlineFigure, inlineColumnImage, columnQuoteText, isColumnHeadingGroup } from "@/lib/columnWebzine";

export { inlineColumnImage } from "@/lib/columnWebzine";

export type EditorField = {
  path: string;
  label: string;
  value: string;
};
type PublishCheck = { label: string; ok: boolean; path: string };

export function newArticleSection(): ColumnArticleSection {
  return { kind: "section", id: `section-${crypto.randomUUID()}`, no: "01", heading: "", body: [""] };
}

export function numberArticleSections(sections: Column["sections"]) {
  let index = 0;
  return sections.map((section) =>
    section.kind === "image" ? section : { ...section, no: String(++index).padStart(2, "0") });
}

export function newColumn(title: string, slug: string, categorySlug: Column["categorySlug"], treatmentSlugs: string[], concerns: string[]): Column {
  return {
    title, slug, categorySlug, treatmentSlugs, concerns, status: "draft",
    primaryTreatment: treatmentSlugs[0],
    summary: "", keyPoints: [""], key_sentences: [],
    shortAnswer: { eyebrow: "핵심 답변", title: "", body: [""] },
    photo: { label: "원장 진료 사진", caption: "글로리의원 대표원장 이호", alt: "글로리의원 대표원장 이호" },
    sections: [newArticleSection()],
    judgement: { recommend: [], notRecommend: [] }, precautions: [],
    faqs: [{ q: "", a: "" }],
    references: [], keywords: [], author: "대표원장 이호", readMinutes: 1,
  };
}

export function fillShortAnswer(column: Column, automatic: { title: boolean; body: boolean }): NonNullable<Column["shortAnswer"]> {
  const answer = column.shortAnswer ?? { eyebrow: "핵심 답변", title: "", body: [""] };
  const sources = [column.summary, ...column.keyPoints].filter((value) => value.trim() && !containsPlaceholder(value));
  const unique = [...new Map(sources.map((value) => [value.trim().replace(/\s+/g, " "), value])).values()];
  const title = !automatic.title || !unique.length ? answer.title
    : unique.length > 1 && unique[0].length <= 400 ? unique[0] : column.title;
  const body = automatic.body ? unique.filter((value) => value.trim().replace(/\s+/g, " ") !== title.trim().replace(/\s+/g, " ")) : answer.body;
  return { ...answer, title, body: body.length ? body : [""] };
}

const defaultConcern = {
  lifting: "sagging",
  pigment: "pigment",
  injection: "regeneration",
  filler: "wrinkle",
} as const satisfies Record<Column["categorySlug"], string>;

export function columnDefaults(firstTreatment?: string) {
  const categorySlug = (firstTreatment ? getTreatment(firstTreatment)?.categorySlug : undefined) ?? "lifting";
  return { categorySlug, concern: defaultConcern[categorySlug] };
}

export function koreanDate() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
}

export function normalizeForPublication(value: Column, date: string): Column {
  const clean = structuredClone(value);
  clean.title = clean.title.trim();
  clean.keyPoints = clean.keyPoints.filter((point) => point.trim());
  clean.summary = clean.summary.trim() || clean.keyPoints[0] || clean.shortAnswer?.body.find((line) => line.trim()) || "";
  if (clean.shortAnswer) {
    const indexes = clean.shortAnswer.body.flatMap((line, index) => line.trim() ? [index] : []);
    clean.shortAnswer.body = indexes.map((index) => clean.shortAnswer!.body[index]);
    if (clean.shortAnswer.bodyStyles) clean.shortAnswer.bodyStyles = indexes.map((index) => clean.shortAnswer!.bodyStyles?.[index] ?? null);
  }
  clean.sections = numberArticleSections(clean.sections.map((section) =>
    section.kind === "image" ? section : {
      ...section, body: section.body.filter((paragraph) => columnQuoteText(paragraph).trim()),
      ...(section.bodyStyles ? { bodyStyles: section.body.flatMap((paragraph, index) => columnQuoteText(paragraph).trim() ? [section.bodyStyles?.[index] ?? null] : []) } : {}),
    }));
  clean.key_sentences = confirmedKeySentences(clean);
  clean.faqs = clean.faqs.filter((faq) => faq.q.trim() || faq.a.trim() || faq.summary?.trim());
  clean.judgement.recommend = clean.judgement.recommend.filter((line) => line.trim());
  clean.judgement.notRecommend = clean.judgement.notRecommend.filter((line) => line.trim());
  clean.precautions = clean.precautions.filter((line) => line.trim());
  clean.metaTitle = clean.metaTitle?.trim() || undefined;
  clean.metaDescription = clean.metaDescription?.trim() || undefined;
  clean.status = "published";
  clean.publishedAt ??= date;
  clean.updatedAt = date;
  const bodyLength = clean.sections.reduce((size, section) => size + (section.kind === "image" ? 0 : section.body.join(" ").length), 0);
  clean.readMinutes = Math.max(1, Math.ceil(bodyLength / 500));
  return clean;
}

export type SpacingSuggestion = { path: string; label: string; before: string; after: string };
export type BracketWarning = { path: string; label: string; text: string };

// Suggests closing a space before a particle/copula that is always written
// attached to the preceding word in standard Korean spacing. Never applied
// automatically - the editor shows this as a per-item [적용] suggestion.
const ALWAYS_ATTACHED = ["처럼", "입니다", "이다"];
const spacingPatterns = ALWAYS_ATTACHED.map((suffix) => new RegExp(`([가-힣A-Za-z0-9])\\s+(${suffix})(?![가-힣])`, "g"));

export function spacingSuggestions(fields: EditorField[]): SpacingSuggestion[] {
  return fields.flatMap((field) => spacingPatterns.flatMap((pattern) => {
    const matches = [...field.value.matchAll(pattern)];
    return matches.map((match) => ({
      path: field.path, label: field.label,
      before: match[0], after: `${match[1]}${match[2]}`,
    }));
  }));
}

export function bracketWarnings(fields: EditorField[]): BracketWarning[] {
  const pairs: [RegExp, RegExp][] = [[/\(/g, /\)/g], [/\[/g, /\]/g], [/（/g, /）/g]];
  return fields.flatMap((field) => {
    if (inlineColumnImage.test(field.value.trim())) return [];
    const sentences = columnQuoteText(field.value).split(/(?<=[.!?。！？])\s+/).filter(Boolean);
    return sentences.flatMap((sentence) => pairs.some(([open, close]) =>
      (sentence.match(open) ?? []).length !== (sentence.match(close) ?? []).length)
      ? [{ path: field.path, label: field.label, text: sentence.trim() }] : []);
  });
}

function textFields(value: unknown, path: string, label: string): EditorField[] {
  if (typeof value === "string") return [{ path, label, value }];
  if (Array.isArray(value)) return value.flatMap((item, i) => textFields(item, `${path}.${i}`, label));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) => textFields(item, `${path}.${key}`, label));
  }
  return [];
}

export function assessColumn(value: Column, date: string) {
  const column = normalizeForPublication(value, date);
  const fields = [
    ...["title", "summary", "shortAnswer", "keyPoints", "key_sentences", "judgement", "precautions", "faqs", "metaTitle", "metaDescription", "authorGreeting"]
      .flatMap((key) => textFields(value[key as keyof Column], key, ({
        title: "제목", summary: "요약", shortAnswer: "핵심 답변", keyPoints: "핵심 요약",
        judgement: "원장 판단", precautions: "주의사항", faqs: "자주 묻는 질문",
        metaTitle: "검색 제목", metaDescription: "검색 설명", authorGreeting: "원장 인사",
      })[key] ?? key)),
    ...value.sections.flatMap((section, index) => textFields(section, `sections.${index}`, `본문 ${index + 1}`)),
  ].filter((field) => !/\.(?:id|kind|no|src|ratio|answeredAt)$/.test(field.path) && !/\.(?:clauseBreaks|lineGroups)\./.test(field.path)).map(field => ({ ...field, value: inlineColumnImage.exec(field.value)?.[1] ?? field.value }));
  const warnings = fields.flatMap((field) => {
    const text = inlineColumnImage.exec(field.value)?.[1] ?? field.value;
    return findAdRuleWarnings(stripMotionMarkup(text)).map((warning) => ({ ...field, ...warning }));
  });
  const placeholders = fields.filter((field) =>
    /\[(?:원장 확인(?::[^\]]*)?|광고 검토|핵심 답변[^\]]*)\]/.test(field.value) || containsPlaceholder(field.value));
  const placeholderPath = placeholders[0]?.path ?? (containsPlaceholder(column) ? "sections" : undefined);
  const imageIssues = column.sections.flatMap((section, index) => {
    const path = `sections.${index}`;
    if (section.kind === "image") {
      return !section.src || !section.alt.trim() ? [`${path}.alt`] : !section.caption.trim() ? [`${path}.caption`] : [];
    }
    const figure = section.figure;
    const issues = figure?.kind === "image" && (!figure.alt.trim() || !figure.caption.trim())
      ? [`${path}.figure.${!figure.alt.trim() ? "alt" : "caption"}`] : [];
    const original = value.sections[index];
    if (original.kind === "image") return issues;
    return [...issues, ...original.body.flatMap((paragraph, line) => {
      const image = resolveInlineFigure(original, paragraph);
      return image && (!image.caption.trim() || !image.alt.trim()) ? [`${path}.body.${line}`] : [];
    })];
  });
  const sourceIssues = value.sections.flatMap((section, index) => {
    const path = `sections.${index}`;
    if (section.kind === "image") return section.source?.trim() ? [] : [`${path}.source`];
    const attached = section.figure?.kind === "image" && !section.figure.source?.trim() ? [`${path}.figure.source`] : [];
    return [...attached, ...section.body.flatMap((paragraph, line) => {
      const image = resolveInlineFigure(section, paragraph);
      return image && !image.source?.trim() ? [`${path}.body.${line}.source`] : [];
    })];
  });
  const imagesOk = (!column.photo.src || Boolean(column.photo.alt.trim() && column.photo.caption.trim())) && !imageIssues.length;
  const articles = column.sections.filter((section) => section.kind !== "image");
  const checks: PublishCheck[] = [
    { label: "제목", ok: Boolean(column.title), path: "title" },
    { label: "핵심 답변", ok: Boolean(column.shortAnswer?.title.trim() && column.shortAnswer.body.length), path: "shortAnswer.title" },
    { label: "본문 1개 이상", ok: articles.length > 0 && articles.every((section, index) =>
      section.heading.trim() && (isColumnHeadingGroup(section, articles[index + 1]) ||
        section.body.some((line) => !inlineColumnImage.test(line) && !line.startsWith("### ")))), path: "sections" },
    { label: "FAQ 1개 이상", ok: column.faqs.length > 0 && column.faqs.every((faq) =>
      faq.q.trim() && faq.a.trim() && !faq.needsReview && !faq.summaryNeedsReview), path: "faqs" },
    { label: "감수일", ok: Boolean(column.reviewedAt && /^\d{4}-\d{2}-\d{2}$/.test(column.reviewedAt) &&
      !Number.isNaN(Date.parse(column.reviewedAt)) && new Date(column.reviewedAt).toISOString().slice(0, 10) === column.reviewedAt), path: "reviewedAt" },
    { label: "이미지 대체텍스트·캡션", ok: imagesOk, path: imageIssues[0] ?? "sections" },
    { label: "자리 표시 제거", ok: !placeholderPath, path: placeholderPath ?? "sections" },
    { label: "의료광고 표현 점검", ok: !warnings.length, path: warnings[0]?.path ?? "sections" },
  ];
  return {
    column, checks, warnings, imageIssues, sourceIssues, placeholderPath,
    spacingSuggestions: spacingSuggestions(fields), bracketWarnings: bracketWarnings(fields),
    ready: checks.every((check) => check.ok) && isPublishable(column),
  };
}
