import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { Column } from "@/content/types";
import { findAdminAccount } from "@/lib/supabase/membership";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { listPreviewDrafts, readNextPreviewColumnNumber, readPreviewDraft } from "./adminPreviewDrafts";
import { normalizeColumnLayout } from "./columnWebzine";
import { isAdminPreview } from "./adminPreview";
import { nextColumnNumber } from "./adminColumnNumber";

export type ColumnRow = {
  id: string;
  slug: string;
  status: "draft" | "published" | "archived";
  title: string;
  category_slug: Column["categorySlug"];
  updated_at: string;
  published_at: string | null;
  data: Column;
};

export type ColumnListRow = Omit<ColumnRow, "data" | "published_at">;

async function readAdminAccess() {
  const client = await createSupabaseServerClient();
  if (!client) return { error: "unauthenticated" } as const;
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return { error: "unauthenticated" } as const;
  const membership = await findAdminAccount(client, data.user.id);
  if (membership.error) return { error: "unavailable" } as const;
  if (!membership.account) return { error: "denied" } as const;
  return { session: { client, account: membership.account } } as const;
}

export async function adminSession() {
  if (isAdminPreview()) return null;
  const access = await readAdminAccess();
  return access.session ?? null;
}

export const requireAdminPage = cache(async () => {
  if (isAdminPreview()) return { client: null, account: null };
  const access = await readAdminAccess();
  if (access.session) return access.session;
  redirect(access.error === "unauthenticated" ? "/admin/login" : `/admin/login?error=${access.error}`);
});

export async function readNextColumnNumber(client: SupabaseClient | null) {
  if (!client) return readNextPreviewColumnNumber();
  const slugs: string[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from("columns").select("slug").order("slug")
      .range(offset, offset + pageSize - 1).returns<{ slug: string }[]>();
    if (error) throw new Error("칼럼 주소를 불러오지 못했습니다.", { cause: error });
    slugs.push(...data.map(({ slug }) => slug));
    if (data.length < pageSize) return nextColumnNumber(slugs);
  }
}

export async function readAdminColumns(client: SupabaseClient | null): Promise<ColumnListRow[]> {
  if (!client) {
    if (!isAdminPreview()) return [];
    const [{ previewColumns }, drafts] = await Promise.all([import("./adminPreviewData"), listPreviewDrafts()]);
    return [...drafts, ...previewColumns];
  }
  const rows: ColumnListRow[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from("columns").select("id,slug,title,status,category_slug,updated_at")
      .neq("status", "archived").order("updated_at", { ascending: false }).order("id")
      .range(offset, offset + pageSize - 1).returns<ColumnListRow[]>();
    if (error) throw new Error("칼럼 목록을 불러오지 못했습니다.", { cause: error });
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export async function readAdminColumn(client: SupabaseClient | null, id: string, retries = 2): Promise<{ row: ColumnRow; workingCopy: Column } | null> {
  if (!client) {
    if (!isAdminPreview()) return null;
    const row = await readPreviewDraft(id) ?? (await import("./adminPreviewData")).previewColumns.find((column) => column.id === id);
    return row ? { row, workingCopy: normalizeColumnLayout(row.data) } : null;
  }
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return null;
  const { data, error } = await client.from("columns")
    .select("id,slug,status,title,category_slug,updated_at,published_at,data")
    .eq("id", id).neq("status", "archived").maybeSingle<ColumnRow>();
  if (error) throw new Error("칼럼을 불러오지 못했습니다.", { cause: error });
  if (!data) return null;

  // Detect a concurrent save between the row and the private draft read.
  if (data.status === "published") {
    const { data: draft, error: draftError } = await client.rpc("admin_column_draft", { column_uuid: id, row_version: data.updated_at });
    if (draftError) throw new Error("임시저장 내용을 불러오지 못했습니다.", { cause: draftError });
    if (!draft && retries > 0) return readAdminColumn(client, id, retries - 1);
    if (!draft) throw new Error("다른 곳에서 수정됨, 새로고침 필요");
    return { row: data, workingCopy: normalizeColumnLayout((draft.data as Column | null) ?? data.data) };
  }

  return { row: data, workingCopy: normalizeColumnLayout(data.data) };
}

export const getAdminColumn = cache(async (id: string) => {
  const { client } = await requireAdminPage();
  const result = await readAdminColumn(client, id);
  if (!result) notFound();
  return result;
});
