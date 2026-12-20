import type { Column } from "@/content/types";

const xerfTitle = "세르프(XERF)와 써마지FLX의 차이, 누구에게 맞을까요?";
const xerfSummary = "세르프는 울쎄라·써마지를 합친 효과를 어느 정도는 내줄 수 있지만, 울쎄라의 효과를 완벽하게 따라갈 순 없습니다.";

export function editorialSlug(column: Pick<Column, "slug" | "originalSlug">) {
  return column.originalSlug ?? column.slug;
}

export type RelatedColumn = Pick<Column, "slug" | "originalSlug" | "title" | "categorySlug" | "heroImage" | "listImage" | "readMinutes">;

export function getRelatedColumns(column: Column, published: readonly Column[]): RelatedColumn[] {
  const treatmentTags = new Set(column.treatmentSlugs);
  const currentSlug = editorialSlug(column);
  const suggested = new Set((column.readNext ?? []).map((item) => item.slug));
  return published
    .filter((candidate) => candidate.slug !== column.slug && editorialSlug(candidate) !== currentSlug)
    .map((candidate) => ({
      candidate,
      sharedTags: candidate.treatmentSlugs.filter((slug) => treatmentTags.has(slug)).length,
      suggested: Number(suggested.has(candidate.slug) || suggested.has(editorialSlug(candidate))),
    }))
    .sort((a, b) => b.sharedTags - a.sharedTags || b.suggested - a.suggested)
    .slice(0, 3)
    .map(({ candidate: { slug, originalSlug, title, categorySlug, heroImage, listImage, readMinutes } }) => ({
      slug, originalSlug, title, categorySlug, heroImage, listImage, readMinutes,
    }));
}

export function hasOriginalFeatureTitle(column: Pick<Column, "slug" | "originalSlug" | "title">) {
  return editorialSlug(column) === "xerf-vs-thermage" && column.title === xerfTitle;
}

export function hasOriginalFeatureSummary(column: Pick<Column, "slug" | "originalSlug" | "summary">) {
  return editorialSlug(column) === "xerf-vs-thermage" && column.summary === xerfSummary;
}
