import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { columns, getColumn, getPublishedColumns as getFilePublishedColumns, isPublishable } from "@/content/columns";
import { getColumnBySlug, getPublishedColumns } from "@/lib/columnsRepo";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { readPublicSiteContent } from "@/lib/contentStore";
import { readPublishedQuestions } from "@/lib/questionStore";
import { automaticColumnSeo, buildMetadata, columnShareImage } from "@/lib/seo";
import { getSeoSettings } from "@/lib/seoSettings";
import { SITE_URL } from "@/content/site";
import { ColumnArticle } from "./ColumnArticle";

type ColumnDetailPageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = true;

export function generateStaticParams() {
  if (getSupabaseConfig()) return [];
  const source = process.env.NODE_ENV === "development" ? columns : getFilePublishedColumns();
  return source.map((column) => ({ slug: column.slug }));
}

export async function generateMetadata({ params }: ColumnDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const column = await getColumnBySlug(slug);
  if (!column || (process.env.NODE_ENV !== "development" && !isPublishable(column))) return {};
  const [content, settings] = await Promise.all([readPublicSiteContent(), getSeoSettings()]);
  const automatic = automaticColumnSeo(column, settings.titleSuffix);
  return buildMetadata(content, {
    title: column.metaTitle?.trim() || automatic.title,
    description: column.metaDescription?.trim() || settings.defaultDescription || automatic.description,
    keywords: column.keywords,
    pathname: `/column/${column.slug}`,
    type: "article",
    imagePath: columnShareImage(column) || settings.defaultOgImage || `/column/${column.slug}/opengraph-image`,
    imageAlt: column.ogImageAlt || column.title,
    publishedAt: column.publishedAt,
    updatedAt: column.updatedAt,
    authorUrl: `${SITE_URL}/doctor/lee-ho`,
    noIndex: !isPublishable(column),
  }, settings);
}

export default async function ColumnDetailPage({ params }: ColumnDetailPageProps) {
  const { slug } = await params;
  const column = await getColumnBySlug(slug);
  if (!column || !isPublishable(column)) notFound();
  const [content, readerQuestions, publishedColumns] = await Promise.all([
    readPublicSiteContent(),
    readPublishedQuestions(column.slug),
    getSupabaseConfig() ? getPublishedColumns() : undefined,
  ]);
  const readNext = (column.readNext ?? []).flatMap((item) => {
    const target = publishedColumns
      ? publishedColumns.find((candidate) => candidate.slug === item.slug || candidate.originalSlug === item.slug)
      : getColumn(item.slug);
    return target ? [{ ...item, slug: target.slug }] : [];
  });
  return <ColumnArticle column={column} content={content} readerQuestions={readerQuestions} readNext={readNext}
    showReview={process.env.NEXT_PUBLIC_SHOW_REVIEW === "true"} />;
}
