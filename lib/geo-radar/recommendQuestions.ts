import type { Column } from "@/content/types";
import { allowedQuestion, inferQuestionTopic } from "./keywordClassify";
import { compactTopic } from "./treatmentAliases";
import { keywordModifierLabels, type KeywordModifier, type QuestionRecommendation, type QuestionVariant, type RootQuestion } from "./types";

export type ReaderQuestionTopic = { id: string; question: string; column_slug: string | null };
export type ColumnTopic = { slug: string; column: Pick<Column, "title" | "treatmentSlugs" | "primaryTreatment" | "sections" | "faqs"> };
type Topic = { question: string; treatmentSlugs: string[]; modifier: KeywordModifier | null };

const rank = (item: QuestionRecommendation) => item.kind === "urgent" ? 0
  : item.kind === "popular" && !item.similar ? 1
  : item.kind === "reader" ? 2
  : item.kind === "variant" && !item.similar ? 3
  : item.kind === "popular" ? 4 : 5;

function columnTopics(columns: ColumnTopic[]): Topic[] {
  return columns.flatMap(({ column }) => {
    const title = { question: column.title, ...inferQuestionTopic(column.title, column.treatmentSlugs) };
    const questions = [
      ...(column.sections ?? []).flatMap((section) => section.kind === "image" ? [] : [section.heading]),
      ...(column.faqs ?? []).map(({ q }) => q),
    ];
    return [title, ...questions.flatMap((question): Topic[] => {
      const topic = inferQuestionTopic(question);
      if (!topic.treatmentSlugs.length) return [];
      // A section explicitly explaining the individual devices also covers
      // their introductory questions, including in a comparison article.
      if (/각각\s*어떤\s*(?:시술|장비)|어떤\s*장비인가|어떤\s*시술인가/.test(question)) {
        return topic.treatmentSlugs.map((slug) => ({ question, treatmentSlugs: [slug], modifier: null }));
      }
      return [{ question, ...topic }];
    })];
  });
}

function hasSimilar(topic: Topic, existing: Topic[]) {
  return existing.some((item) => compactTopic(item.question) === compactTopic(topic.question)
    || (item.modifier === topic.modifier && item.treatmentSlugs.some((slug) => topic.treatmentSlugs.includes(slug))));
}

const monthly = (volume: number) => `월 ${volume.toLocaleString("ko-KR")}회`;

function rootTopic(root: RootQuestion): Topic {
  const fallback = root.treatment_slugs.length ? root.treatment_slugs : root.treatment_slug ? [root.treatment_slug] : [];
  const inferred = inferQuestionTopic(root.question, fallback);
  return { question: root.question, treatmentSlugs: fallback.length ? fallback : inferred.treatmentSlugs, modifier: root.modifier ?? inferred.modifier };
}

function deduplicate(items: QuestionRecommendation[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = compactTopic(item.question);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function buildRecommendations(roots: RootQuestion[], variants: QuestionVariant[], readers: ReaderQuestionTopic[], columns: ColumnTopic[], measurementMisses?: ReadonlyMap<string, { misses: number; verified: number }>) {
  const existing = columnTopics(columns);
  const eligible = roots.filter((root) => root.status !== "rejected" && root.status !== "archived" && allowedQuestion(root.question));
  const rootMap = new Map(eligible.map((root) => [root.id, root]));
  const popular: QuestionRecommendation[] = eligible.flatMap((root) => {
    const topic = rootTopic(root);
    const measurement = measurementMisses?.get(`root:${root.id}`);
    const urgent = measurementMisses ? Boolean(measurement?.misses) : root.measured_at !== null && root.glory_mentioned === false;
    const similar = hasSimilar(topic, existing);
    if (!urgent && root.search_volume <= 0) return [];
    return [{ ...topic, id: `root:${root.id}`, kind: urgent ? "urgent" : "popular", searchVolume: root.search_volume, similar,
      missedCount: measurement?.misses,
      reason: urgent ? measurement ? `AI 미노출 ${measurement.misses}/${measurement.verified}회 · ${monthly(root.search_volume)}` : "AI 답변에 글로리 미노출" : `${monthly(root.search_volume)}${similar ? "" : " · 칼럼 없음"}`,
      intent: topic.modifier ? keywordModifierLabels[topic.modifier] : "기본" }];
  });

  const approvedVariants: QuestionRecommendation[] = variants.flatMap((variant) => {
    const root = rootMap.get(variant.root_question_id);
    if (!root || variant.status !== "approved" || !allowedQuestion(variant.question)) return [];
    const parent = rootTopic(root);
    const inferred = inferQuestionTopic(variant.question, parent.treatmentSlugs);
    const topic = { question: variant.question, ...inferred, modifier: inferred.modifier ?? parent.modifier };
    const volume = variant.search_volume ?? root.search_volume;
    const similar = hasSimilar(topic, existing);
    const measurement = measurementMisses?.get(`variant:${variant.id}`);
    return [{ ...topic, id: `variant:${variant.id}`, kind: measurement?.misses ? "urgent" : "variant", searchVolume: volume, similar, missedCount: measurement?.misses,
      reason: measurement?.misses ? `AI 미노출 ${measurement.misses}/${measurement.verified}회 · ${monthly(volume)}` : variant.search_volume !== null ? `${monthly(volume)}${similar ? "" : " · 칼럼 없음"}` : "승인된 베리에이션",
      intent: variant.intent || (topic.modifier ? keywordModifierLabels[topic.modifier] : "기본") }];
  });

  const readerGroups = new Map<string, { reader: ReaderQuestionTopic; count: number }>();
  for (const reader of readers.filter(({ question }) => allowedQuestion(question))) {
    const key = compactTopic(reader.question);
    const group = readerGroups.get(key);
    readerGroups.set(key, { reader: group?.reader ?? reader, count: (group?.count ?? 0) + 1 });
  }
  const inbox = [...readerGroups.values()].sort((a, b) => b.count - a.count).map(({ reader, count }): QuestionRecommendation => {
    const linked = columns.find(({ slug }) => slug === reader.column_slug)?.column;
    const primary = linked?.primaryTreatment ?? linked?.treatmentSlugs[0];
    const topic = { question: reader.question, ...inferQuestionTopic(reader.question, primary ? [primary] : []) };
    return { ...topic, id: `reader:${reader.id}`, kind: "reader", searchVolume: 0, similar: hasSimilar(topic, existing), reason: `환자 질문 ${count}건` };
  });

  const recommendations = deduplicate([...popular, ...inbox, ...approvedVariants].sort((a, b) => rank(a) - rank(b) || (b.missedCount ?? 0) - (a.missedCount ?? 0) || b.searchVolume - a.searchVolume));
  // FAQ candidates include additional root questions even while awaiting approval;
  // unpublished answers will be blank and marked for the director's review.
  const otherRoots: QuestionRecommendation[] = eligible.map((root) => {
    const topic = rootTopic(root);
    return { ...topic, id: `root:${root.id}`, kind: "popular", searchVolume: root.search_volume, similar: hasSimilar(topic, existing),
      reason: root.search_volume ? monthly(root.search_volume) : "관련 질문", intent: topic.modifier ? keywordModifierLabels[topic.modifier] : "기본" };
  });
  const related = deduplicate([...otherRoots, ...approvedVariants].sort((a, b) => b.searchVolume - a.searchVolume));
  return { recommendations, related };
}

export function relatedFaqs(related: QuestionRecommendation[], treatmentSlugs: string[], title: string) {
  const questionKey = compactTopic(title);
  return related.filter((item) => compactTopic(item.question) !== questionKey && item.treatmentSlugs.some((slug) => treatmentSlugs.includes(slug)))
    .slice(0, 5);
}
