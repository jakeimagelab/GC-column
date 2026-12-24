import type { Metadata } from "next";
import { ColumnEditor } from "@/app/admin/ColumnEditor";
import { ColumnEditorShell } from "@/app/admin/ColumnEditorShell";
import { isAdminPreview } from "@/lib/adminPreview";
import { previewColumns } from "@/lib/adminPreviewData";
import { getRelatedColumns } from "@/lib/column-display";
import { getPublishedColumns } from "@/lib/columnsRepo";
import { newArticleSection, newColumn } from "@/lib/adminColumns";
import { getAdminColumn } from "@/lib/adminColumnStore";
import { readPublicSiteContent } from "@/lib/contentStore";
import { editorDocMismatch } from "@/lib/columnEditorDoc";
import { aiDraftConfig } from "@/lib/aiColumnDraft";
import { imageApiKey } from "@/lib/aiColumnImages";

export const metadata: Metadata = { title: "칼럼 편집" };
export const maxDuration = 180;

export default async function EditColumn({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ example?: string; frame?: string }>;
}) {
  const [{ id }, { example, frame }] = await Promise.all([params, searchParams]);
  // The editor runs in its own frame (its own scroll and history).
  if (frame !== "1") {
    await getAdminColumn(id);
    const query = new URLSearchParams({ frame: "1", ...(example ? { example } : {}) });
    return <ColumnEditorShell src={`/admin/columns/${encodeURIComponent(id)}/edit?${query}`} />;
  }
  const [{ row, workingCopy }, content, related] = await Promise.all([
    getAdminColumn(id), readPublicSiteContent(),
    isAdminPreview() ? previewColumns.map(({ data }) => data) : getPublishedColumns(),
  ]);
  let column = workingCopy;
  if (isAdminPreview() && example === "blank") {
    column = newColumn(workingCopy.title, workingCopy.slug, workingCopy.categorySlug, workingCopy.treatmentSlugs, workingCopy.concerns ?? []);
  } else if (isAdminPreview() && example === "review") {
    column = { ...workingCopy, sections: [
      ...workingCopy.sections,
      { ...newArticleSection(), heading: "발행 전 점검 예시", body: ["부작용 없이 끝나는 리프팅이라는 표현을 점검합니다."] },
      { kind: "image", src: "/uploads/columns/thermage-vs-ulthera/figure-1.png", alt: "", caption: "원리 그림" },
    ] };
  }
  return <ColumnEditor row={row} initialColumn={column} content={content} relatedColumns={getRelatedColumns(column, related)} aiAvailable={Boolean(aiDraftConfig().key)} imageAiAvailable={Boolean(imageApiKey())} docMismatch={editorDocMismatch(column)} />;
}
