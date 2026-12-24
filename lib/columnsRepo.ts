import "server-only";

import { unstable_cache } from "next/cache";
import {
  columns as fileColumns,
  getPublishedColumns as getFilePublishedColumns,
  getVisibleColumn as getFileVisibleColumn,
  isPublishable,
} from "@/content/columns";
import type { Column } from "@/content/types";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createSupabasePublicClient } from "@/lib/supabase/server";
import { normalizeColumnLayout } from "@/lib/columnWebzine";

const PAGE_SIZE = 500;
const fileOrder = new Map(fileColumns.map((column, index) => [column.slug, index]));

const readPublishedColumns = unstable_cache(async (projectUrl: string) => {
  const client = createSupabasePublicClient();
  if (!projectUrl || !client) {
    throw new Error("Supabase columns client is not configured.");
  }

  const result: Column[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await client.from("columns")
      .select("data,published_at,updated_at")
      .eq("status", "published")
      .order("slug")
      .range(offset, offset + PAGE_SIZE - 1)
      .returns<{ data: Column; published_at: string | null; updated_at: string }[]>();

    if (error) throw new Error("공개 칼럼을 불러오지 못했습니다.", { cause: error });
    result.push(...data.map((row) => ({
      ...row.data,
      publishedAt: row.published_at ?? row.data.publishedAt,
      // The row version also changes during private draft autosaves; the public
      // snapshot records its last published update separately.
      updatedAt: row.data.updatedAt ?? (!row.data.publishedAt ? row.updated_at.slice(0, 10) : undefined),
    })).filter(isPublishable).map(normalizeColumnLayout));
    if (data.length < PAGE_SIZE) break;
  }

  return result.sort((a, b) =>
    (b.updatedAt ?? b.publishedAt ?? "").localeCompare(a.updatedAt ?? a.publishedAt ?? "") ||
    (fileOrder.get(a.slug) ?? fileColumns.length) - (fileOrder.get(b.slug) ?? fileColumns.length) ||
    a.slug.localeCompare(b.slug)
  );
}, ["published-columns"], { tags: ["columns"], revalidate: 300 });

export async function getPublishedColumns(): Promise<Column[]> {
  const config = getSupabaseConfig();
  return config ? readPublishedColumns(config.url) : getFilePublishedColumns();
}

// Categories with at least one published column (header menus link only to these).
export async function getColumnCategorySlugs(): Promise<string[]> {
  return [...new Set((await getPublishedColumns()).map((column) => column.categorySlug))];
}

export async function getColumnBySlug(slug: string): Promise<Column | undefined> {
  if (!getSupabaseConfig()) return getFileVisibleColumn(slug);
  return (await getPublishedColumns()).find((column) => column.slug === slug);
}
