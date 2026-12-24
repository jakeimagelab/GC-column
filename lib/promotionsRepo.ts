import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connection } from "next/server";
import { cache } from "react";
import { isAdminPreview } from "./adminPreview";
import { getPublishedColumns } from "./columnsRepo";
import { blankPromotion, promotionStatus, readPromotionItems, type Promotion } from "./promotions";
import { createSupabaseAdminClient } from "./supabase/admin";
import { getSupabaseConfig } from "./supabase/config";
import { createSupabasePublicClient } from "./supabase/server";

const previewPath = join(tmpdir(), `glory-promotions-${createHash("sha256").update(process.cwd()).digest("hex").slice(0, 12)}.json`);
const stamp = "2026-12-12T01:00:00Z";
export const promotionRequestTime = cache(() => Date.now());
const samples: Promotion[] = ([
  { slug: "glory-4th-anniversary", title: "4주년 기념 이벤트", category: "기념", thumb_image: "/uploads/glory-gallery-overview.webp" },
  { slug: "signature-lifting", title: "시그니처 리프팅 × 물광주사", category: "리프팅", thumb_image: "/uploads/glory-equipment-thermage-flx.png", thumb_mode: "equipment", thumb_bg: "thermage" },
  { slug: "onda-event", title: "ONDA EVENT", category: "리프팅", thumb_image: "/uploads/promotion/glory-equipment-onda-body.png", thumb_mode: "equipment", thumb_bg: "onda", related_treatment: "onda" },
  { slug: "first-treatment", title: "글로리에서의 첫 시술, 부담 없이", category: "첫 방문", thumb_image: "/uploads/glory-gallery-reception.webp" },
  { slug: "glorycell-skinbooster", title: "글로리셀 × 스킨부스터", category: "스킨부스터", thumb_image: "/uploads/promotion/glory-skinbooster.webp", thumb_overlay: false },
  { slug: "premium-lifting", title: "프리미엄 리프팅 모음전", category: "리프팅", thumb_image: "/uploads/glory-equipment-ulthera-prime.png", thumb_mode: "equipment", thumb_bg: "ulthera" },
] satisfies Partial<Promotion>[]).map((sample, index) => ({
  ...blankPromotion,
  ...sample,
  id: `2d33fd25-05e4-477f-9e33-${String(index + 1).padStart(12, "0")}`,
  items: [{ name: "[시술 구성]", sub: "", regular_price: "", event_price: "[이벤트가]" }],
  enabled: true, sort_order: index, created_at: stamp, updated_at: stamp,
}));

async function previewPromotions() {
  try {
    const rows = JSON.parse(await readFile(previewPath, "utf8")) as Promotion[];
    return rows.map((row) => ({
      ...row,
      thumb_overlay: row.thumb_overlay ?? samples.find(({ id }) => id === row.id)?.thumb_overlay ?? true,
    }));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return samples;
  }
}

export async function getPromotionRelatedColumns() {
  if (!isAdminPreview()) return getPublishedColumns();
  const { previewColumns } = await import("./adminPreviewData");
  return previewColumns.filter(({ status }) => status === "published");
}

let pendingPreviewWrite: Promise<unknown> = Promise.resolve();

export function writePreviewPromotions<Result>(update: (rows: Promotion[]) => { rows?: Promotion[]; result: Result }) {
  if (!isAdminPreview()) throw new Error("Promotion preview is only available in development");

  const write = pendingPreviewWrite.then(async () => {
    const { rows, result } = update(await previewPromotions());
    if (rows) {
      const temp = `${previewPath}-${randomUUID()}.tmp`;
      await writeFile(temp, JSON.stringify(rows), { mode: 0o600 });
      await rename(temp, previewPath);
    }
    return result;
  });
  pendingPreviewWrite = write.catch(() => {});
  return write;
}

type Client = NonNullable<ReturnType<typeof createSupabasePublicClient>>;

async function readRows(client: Client) {
  const rows: Promotion[] = [];
  const limit = 500;
  for (let offset = 0; ; offset += limit) {
    const { data, error } = await client.from("promotions").select("*").order("sort_order").order("id")
      .range(offset, offset + limit - 1).returns<Promotion[]>();
    if (error) throw new Error("Could not read promotions", { cause: error });
    rows.push(...data.map((row) => ({ ...row, items: readPromotionItems(row.items) })));
    if (data.length < limit) return rows;
  }
}

export const getActivePromotions = cache(async () => {
  const preview = isAdminPreview();
  if (!preview && !getSupabaseConfig()) return [];
  // The sitemap and homepage must observe changes at the actual start/end instant.
  await connection();
  try {
    const client = preview ? null : createSupabasePublicClient();
    const rows = preview ? await previewPromotions() : client ? await readRows(client) : [];
    const now = promotionRequestTime();
    return rows.filter((row) => row.thumb_image && promotionStatus(row, now) === "live");
  } catch (error) {
    console.error("Public promotions read failed", (error as Error).cause ?? error);
    return [];
  }
});

// Whether any event is live, for the "프로모션" menus. Pages rendered per
// request pass getActivePromotions().length instead; statically rendered pages
// use this and follow their own revalidation.
export const hasLivePromotions = cache(async () => {
  const preview = isAdminPreview();
  if (!preview && !getSupabaseConfig()) return false;
  try {
    const client = preview ? null : createSupabasePublicClient();
    const rows = preview ? await previewPromotions() : client ? await readRows(client) : [];
    const now = Date.now();
    return rows.some((row) => row.thumb_image && promotionStatus(row, now) === "live");
  } catch (error) {
    console.error("Public promotions read failed", (error as Error).cause ?? error);
    return false;
  }
});

// Callers of these two helpers have checked the current user's admin membership.
export const getAdminPromotions = cache(async () => {
  return isAdminPreview() ? previewPromotions() : readRows(createSupabaseAdminClient());
});

export const getAdminPromotionBySlug = cache(async (slug: string) => {
  if (isAdminPreview()) return (await previewPromotions()).find((row) => row.slug === slug);
  const { data, error } = await createSupabaseAdminClient().from("promotions").select("*").eq("slug", slug).maybeSingle<Promotion>();
  if (error) throw new Error("Could not read promotion", { cause: error });
  return data ? { ...data, items: readPromotionItems(data.items) } : undefined;
});
