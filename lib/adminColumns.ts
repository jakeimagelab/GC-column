import type { Column, ColumnArticleSection } from "@/content/types";
import { containsPlaceholder } from "@/content/columns";
import { getTreatment } from "@/content/treatments";
import { confirmedKeySentences, columnQuoteText } from "@/lib/columnWebzine";
import { sectionParagraphs } from "@/lib/sectionText";

export { inlineColumnImage } from "@/lib/columnWebzine";

export type EditorField = {
  path: string;
  label: string;
  value: string;
};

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
  const bodyLength = clean.sections.reduce((size, section) => size + (section.kind === "image" ? 0 : sectionParagraphs(section).join(" ").length), 0);
  clean.readMinutes = Math.max(1, Math.ceil(bodyLength / 500));
  return clean;
}

export type SpacingSuggestion = { path: string; label: string; before: string; after: string };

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
