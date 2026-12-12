"use server";

import { revalidatePath } from "next/cache";
import { getTreatment, isTreatmentPageVisible } from "@/content/treatments";
import { adminSession } from "@/lib/adminColumnStore";
import { prepareAdminWebp } from "@/lib/adminImageUpload";
import { isAdminPreview } from "@/lib/adminPreview";
import { popupDateBoundary, popupLink } from "@/lib/popups";
import { validPromotionSlug } from "@/lib/promotionPaths";
import { promotionBackgrounds, promotionRanges, type Promotion, type PromotionFields, type PromotionItem } from "@/lib/promotions";
import { getAdminPromotionBySlug, getPromotionRelatedColumns, writePreviewPromotions } from "@/lib/promotionsRepo";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type Command = "toggle" | "up" | "down";
type OptionalFields = "thumb_image" | "thumb_overlay" | "detail_image" | "related_column_slug";
type Changes = Omit<PromotionFields, OptionalFields> & Partial<Pick<PromotionFields, OptionalFields>>;
type Result = { ok: boolean; message: string; slug?: string };

const unauthorized = { ok: false, message: "관리자 로그인이 필요합니다." };
const failed = { ok: false, message: "프로모션을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
const isId = (value: string) => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const isVersion = (value: string) => value.length <= 80 && Number.isFinite(Date.parse(value));

function finish(outcome: string, slug?: string): Result {
  if (outcome === "conflict") return { ok: false, message: "다른 곳에서 수정했습니다. 새로고침 뒤 다시 시도해 주세요." };
  if (outcome === "duplicate_slug") return { ok: false, message: "이미 사용 중인 주소입니다." };
  if (outcome === "required_image") return { ok: false, message: "켜기 전에 썸네일을 올려 주세요." };
  if (outcome !== "saved" && outcome !== "unchanged") return failed;
  revalidatePath("/admin/promotions");
  revalidatePath("/admin/popups");
  revalidatePath("/promotion", "layout");
  revalidatePath("/");
  revalidatePath("/sitemap.xml");
  return { ok: true, message: "프로모션을 저장했습니다.", slug };
}

function text(form: FormData, field: string, max: number) {
  const value = form.get(field);
  if (typeof value !== "string" || value.length > max || value.includes("\0")) throw new Error("Invalid input");
  return value.trim();
}

function itemsFrom(form: FormData): PromotionItem[] {
  const names = form.getAll("item_name");
  const subs = form.getAll("item_sub");
  const regularPrices = form.getAll("item_regular_price");
  const eventPrices = form.getAll("item_event_price");
  if (names.length > 60 || [subs, regularPrices, eventPrices].some((values) => values.length !== names.length)) throw new Error("Invalid items");
  const cell = (value: FormDataEntryValue, max: number) => {
    if (typeof value !== "string" || value.length > max || value.includes("\0")) throw new Error("Invalid item");
    return value.trim();
  };
  return names.map((name, index) => ({
    name: cell(name, 150),
    sub: cell(subs[index], 200),
    regular_price: cell(regularPrices[index], 80),
    event_price: cell(eventPrices[index], 80),
  })).filter((row) => Object.values(row).some(Boolean));
}

export async function checkPromotionSlug(slug: string, id: string) {
  if (!isAdminPreview() && !await adminSession()) return unauthorized;
  if (!validPromotionSlug(slug)) return { ok: false, message: "영문 소문자, 숫자, 하이픈으로 주소를 입력해 주세요." };
  try {
    const existing = await getAdminPromotionBySlug(slug);
    return existing && existing.id !== id ? finish("duplicate_slug") : { ok: true, message: "사용 가능한 주소입니다." };
  } catch {
    return failed;
  }
}

export async function changePromotion(id: string, version: string, operation: Command, enabled: boolean): Promise<Result> {
  const preview = isAdminPreview();
  if (!preview && !await adminSession()) return unauthorized;
  if (!isId(id) || !isVersion(version) || !["toggle", "up", "down"].includes(operation) || typeof enabled !== "boolean") return failed;
  try {
    if (preview) {
      return finish(await writePreviewPromotions((rows) => {
        const index = rows.findIndex((row) => row.id === id && row.updated_at === version);
        if (index < 0) return { result: "conflict" };
        const row = rows[index];
        const updated_at = new Date().toISOString();
        if (operation === "toggle") {
          if (enabled && !row.thumb_image) return { result: "required_image" };
          return { result: "saved", rows: rows.map((entry) => entry.id === id ? { ...entry, enabled, updated_at } : entry) };
        }
        const otherIndex = index + (operation === "up" ? -1 : 1);
        if (!rows[otherIndex]) return { result: "unchanged" };
        const next = rows.slice();
        const other = rows[otherIndex];
        next[index] = { ...other, sort_order: row.sort_order, updated_at };
        next[otherIndex] = { ...row, sort_order: other.sort_order, updated_at };
        return { result: "saved", rows: next };
      }));
    }
    const { data, error } = await createSupabaseAdminClient().rpc("manage_promotion", {
      operation, promotion_id: id, expected_version: version, changes: { enabled },
    });
    return error ? failed : finish(data);
  } catch {
    return failed;
  }
}

export async function savePromotion(form: FormData): Promise<Result> {
  const preview = isAdminPreview();
  if (!preview && !await adminSession()) return unauthorized;

  let id: string, version: string, changes: Changes;
  try {
    id = text(form, "id", 36);
    version = text(form, "version", 80);
    if ((id && !isId(id)) || (version && !isVersion(version)) || Boolean(id) !== Boolean(version)) return failed;
    const slug = text(form, "slug", 120);
    const title = text(form, "title", 150);
    if (!title || !validPromotionSlug(slug)) return { ok: false, message: "제목과 영문 소문자 주소를 확인해 주세요." };
    const starts_at = popupDateBoundary(text(form, "starts_at", 10));
    const ends_at = popupDateBoundary(text(form, "ends_at", 10), true);
    if (starts_at && ends_at && starts_at >= ends_at) return { ok: false, message: "종료일은 시작일과 같거나 이후여야 합니다." };
    const booking = text(form, "booking_url", 1800);
    const booking_url = popupLink(booking)?.href ?? null;
    if (booking && !booking_url) return { ok: false, message: "예약 주소를 확인해 주세요." };
    const thumb_mode = text(form, "thumb_mode", 12);
    const overlay = form.get("thumb_overlay");
    if (overlay !== null && overlay !== "true" && overlay !== "false") return failed;
    const thumb_bg = text(form, "thumb_bg", 12);
    if ((thumb_mode !== "photo" && thumb_mode !== "equipment") || !Object.hasOwn(promotionBackgrounds, thumb_bg)) return failed;
    const ranges = Object.fromEntries(Object.entries(promotionRanges).map(([field, range]) => {
      const value = Number(text(form, field, 8));
      if (!Number.isInteger(value) || value < range.min || value > range.max) throw new Error("Invalid placement");
      return [field, value];
    })) as Pick<Promotion, keyof typeof promotionRanges>;
    const related_treatment = text(form, "related_treatment", 120) || null;
    const related_column_slug = form.has("related_column_slug") ? text(form, "related_column_slug", 120) || null : undefined;
    if (related_treatment && (!getTreatment(related_treatment) || !isTreatmentPageVisible(related_treatment))) throw new Error("Invalid treatment");
    if (related_column_slug && !(await getPromotionRelatedColumns()).some(({ slug }) => slug === related_column_slug)) throw new Error("Invalid column");
    changes = {
      slug, title, starts_at, ends_at, booking_url, thumb_mode, ...ranges,
      thumb_bg: thumb_bg as Promotion["thumb_bg"],
      summary: text(form, "summary", 250), category: text(form, "category", 60),
      target: text(form, "target", 220), detail_image_alt: text(form, "detail_image_alt", 300),
      notice: text(form, "notice", 3000), items: itemsFrom(form),
      related_treatment, enabled: form.get("enabled") === "on",
      ...(overlay !== null ? { thumb_overlay: overlay === "true" } : {}),
      ...(related_column_slug !== undefined ? { related_column_slug } : {}),
      ...(form.get("removeDetail") === "on" ? { detail_image: null } : {}),
    };
  } catch {
    return { ok: false, message: "입력값, 가격표, 연결 페이지와 노출 기간을 확인해 주세요." };
  }

  let images;
  try {
    images = await Promise.all([prepareAdminWebp(form, "thumb"), prepareAdminWebp(form, "detail")]);
  } catch {
    return { ok: false, message: "1.7MB 이하의 JPG, PNG, WebP 또는 AVIF 이미지인지 확인해 주세요." };
  }

  const promotionId = id || crypto.randomUUID();
  try {
    if (preview) {
      if (images[0]) changes.thumb_image = `data:image/webp;base64,${images[0].toString("base64")}`;
      if (images[1]) changes.detail_image = `data:image/webp;base64,${images[1].toString("base64")}`;

      const result = await writePreviewPromotions((rows) => {
        const current = rows.find((row) => row.id === id);
        if (id && current?.updated_at !== version) return { result: "conflict" };
        if (rows.some((row) => row.slug === changes.slug && row.id !== id)) return { result: "duplicate_slug" };
        const thumb_image = changes.thumb_image ?? current?.thumb_image ?? "";
        if (changes.enabled && !thumb_image) return { result: "required_image" };
        const updated_at = new Date().toISOString();
        const next: Promotion = {
          ...current, ...changes, id: promotionId, thumb_image, updated_at,
          thumb_overlay: changes.thumb_overlay ?? current?.thumb_overlay ?? true,
          related_column_slug: changes.related_column_slug !== undefined ? changes.related_column_slug : current?.related_column_slug ?? null,
          detail_image: changes.detail_image !== undefined ? changes.detail_image : current?.detail_image ?? null,
          created_at: current?.created_at ?? updated_at,
          sort_order: current?.sort_order ?? Math.max(-1, ...rows.map((row) => row.sort_order)) + 1,
        };
        return { result: "saved", rows: current ? rows.map((row) => row.id === id ? next : row) : [...rows, next] };
      });
      return finish(result, changes.slug);
    }

    const client = createSupabaseAdminClient();
    const storage = client.storage.from("promotion-images");
    const uploaded: string[] = [];
    for (const [field, image] of [["thumb_image", images[0]], ["detail_image", images[1]]] as const) {
      if (!image) continue;
      const path = `${promotionId}/${crypto.randomUUID()}.webp`;
      const { error } = await storage.upload(path, image, { contentType: "image/webp", cacheControl: "31536000" });
      if (error) {
        if (uploaded.length) await storage.remove(uploaded);
        return { ok: false, message: "이미지를 올리지 못했습니다." };
      }
      uploaded.push(path);
      changes[field] = storage.getPublicUrl(path).data.publicUrl;
    }
    const { data, error } = await client.rpc("manage_promotion", {
      operation: "save", promotion_id: promotionId, expected_version: version || null, changes,
    });
    if (!error && data !== "saved" && uploaded.length) await storage.remove(uploaded);
    return error ? failed : finish(data, changes.slug);
  } catch {
    return failed;
  }
}
