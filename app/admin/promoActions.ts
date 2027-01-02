"use server";

import { revalidatePath } from "next/cache";
import { adminSession } from "@/lib/adminColumnStore";
import { prepareAdminWebp } from "@/lib/adminImageUpload";
import { isAdminPreview } from "@/lib/adminPreview";
import { PROMO_PHOTO_BYTES, PROMO_PHOTO_EDGE, readPromoData, type PromoData } from "@/lib/promo";
import { isPromoPhoto, PROMO_BUCKET, writePreviewPromo } from "@/lib/promoRepo";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type Result = { ok: true; savedAt: string } | { ok: false; message: string };

const unauthorized = { ok: false, message: "관리자 로그인이 필요합니다." } as const;
const failed = { ok: false, message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." } as const;
const conflict = { ok: false, message: "다른 곳에서 먼저 저장했습니다. 새로고침한 뒤 다시 고쳐 주세요." } as const;
const isVersion = (value: unknown): value is string => typeof value === "string" && value.length <= 80 && Number.isFinite(Date.parse(value));

async function manage(operation: "save" | "publish", version: string | null, data: PromoData | null, published: boolean | null): Promise<Result> {
  let savedAt: string;
  if (isAdminPreview()) {
    const saved = await writePreviewPromo((current) => {
      if ((current?.updated_at ?? null) !== version) return null;
      if (operation === "publish") return current && { ...current, published: Boolean(published) };
      return data && { data, published: current?.published ?? false, updated_at: new Date().toISOString() };
    });
    if (!saved) return conflict;
    savedAt = saved.updated_at;
  } else {
    const { data: outcome, error } = await createSupabaseAdminClient().rpc("manage_promo_page", {
      operation, expected_version: version, page_data: data, is_published: published,
    });
    if (error) {
      console.error("Promo page save failed", error.code);
      // PGRST202: the function is not there yet.
      return error.code === "PGRST202" ? { ok: false, message: "저장할 곳이 아직 없습니다. Supabase에서 0016_promo_page.sql을 먼저 실행해 주세요." } : failed;
    }
    if (outcome?.result === "conflict") return conflict;
    if (outcome?.result !== "saved" || !isVersion(outcome.updated_at)) return failed;
    savedAt = outcome.updated_at;
  }
  revalidatePath("/promo", "layout");
  revalidatePath("/admin/promotions");
  return { ok: true, savedAt };
}

export async function savePromoPage(value: unknown, version: string | null): Promise<Result> {
  if (!isAdminPreview() && !await adminSession()) return unauthorized;
  if (version !== null && !isVersion(version)) return failed;
  let data: PromoData;
  try {
    data = readPromoData(value, { isPhoto: isPromoPhoto });
  } catch (error) {
    console.error("Promo page rejected", (error as Error).message);
    return { ok: false, message: "저장할 수 없는 값이 있습니다. 빈 이름이나 금액이 없는지 확인해 주세요." };
  }
  try { return await manage("save", version, data, null); } catch { return failed; }
}

export async function publishPromoPage(published: boolean, version: string): Promise<Result> {
  if (!isAdminPreview() && !await adminSession()) return unauthorized;
  if (typeof published !== "boolean" || !isVersion(version)) return failed;
  try { return await manage("publish", version, null, published); } catch { return failed; }
}

export async function uploadPromoPhoto(form: FormData): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  if (!isAdminPreview() && !await adminSession()) return unauthorized;
  const unusable = { ok: false, message: "JPG, PNG, WebP 또는 AVIF 사진인지 확인해 주세요." } as const;
  let image;
  try { image = await prepareAdminWebp(form, "photo", { maxBytes: PROMO_PHOTO_BYTES, maxEdge: PROMO_PHOTO_EDGE }); } catch { return unusable; }
  if (!image) return unusable;
  if (isAdminPreview()) return { ok: true, url: `data:image/webp;base64,${image.toString("base64")}` };
  try {
    const storage = createSupabaseAdminClient().storage.from(PROMO_BUCKET);
    const path = `promo/${crypto.randomUUID()}.webp`;
    const { error } = await storage.upload(path, image, { contentType: "image/webp", cacheControl: "31536000" });
    if (error) throw error;
    return { ok: true, url: storage.getPublicUrl(path).data.publicUrl };
  } catch {
    return { ok: false, message: "사진을 올리지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}
