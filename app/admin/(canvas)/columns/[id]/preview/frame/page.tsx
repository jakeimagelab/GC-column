import { ColumnArticle } from "@/app/column/[slug]/ColumnArticle";
import { isAdminPreview } from "@/lib/adminPreview";
import { previewColumns } from "@/lib/adminPreviewData";
import { getAdminColumn } from "@/lib/adminColumnStore";
import { readPublicSiteContent } from "@/lib/contentStore";
import { getPublishedColumns } from "@/lib/columnsRepo";
import { getRelatedColumns } from "@/lib/column-display";
import { readPublishedQuestions } from "@/lib/questionStore";
import { normalizeForPublication, koreanDate } from "@/lib/adminColumns";
import { publicColumn } from "@/lib/publicColumn";

export default async function PreviewFrame({ params }: { params: Promise<{ id: string }> }) {
  const { row, workingCopy } = await getAdminColumn((await params).id);
  const [content, related, readerQuestions] = await Promise.all([
    readPublicSiteContent(),
    isAdminPreview() ? previewColumns.map(({ data }) => data) : getPublishedColumns(),
    isAdminPreview() ? [] : readPublishedQuestions(row.slug),
  ]);
  const column = row.status === "published" && workingCopy === row.data
    ? row.data
    : normalizeForPublication({ ...workingCopy, publishedAt: row.published_at ?? undefined }, koreanDate());
  return <ColumnArticle column={publicColumn(column)} content={content} readerQuestions={readerQuestions} relatedColumns={getRelatedColumns(column, related)} mode="preview" />;
}
