import { ColumnArticle } from "@/app/column/[slug]/ColumnArticle";
import { isAdminPreview } from "@/lib/adminPreview";
import { previewColumns } from "@/lib/adminPreviewData";
import { getAdminColumn } from "@/lib/adminColumnStore";
import { readSiteContent } from "@/lib/contentStore";
import { getPublishedColumns } from "@/lib/columnsRepo";
import { readPublishedQuestions } from "@/lib/questionStore";
import { normalizeForPublication, koreanDate } from "@/lib/adminColumns";

export default async function PreviewFrame({ params }: { params: Promise<{ id: string }> }) {
  const { row, workingCopy } = await getAdminColumn((await params).id);
  const [content, related, readerQuestions] = await Promise.all([
    readSiteContent(),
    isAdminPreview() ? previewColumns.map(({ data }) => data) : getPublishedColumns(),
    isAdminPreview() ? [] : readPublishedQuestions(row.slug),
  ]);
  const readNext = (workingCopy.readNext ?? []).filter((item) => related.some((column) => column.slug === item.slug));
  const column = row.status === "published" && workingCopy === row.data
    ? row.data
    : normalizeForPublication({ ...workingCopy, publishedAt: row.published_at ?? undefined }, koreanDate());
  return <ColumnArticle column={column} content={content} readerQuestions={readerQuestions} readNext={readNext} mode="preview" />;
}
