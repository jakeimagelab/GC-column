"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { adminSession } from "@/lib/adminColumnStore";
import { prepareAdminWebp } from "@/lib/adminImageUpload";
import { isAdminPreview } from "@/lib/adminPreview";
import { MAX_HOME_POPUPS, popupDateBoundary, popupLink, popupPosition, type PopupPlacement } from "@/lib/popups";
import { POPUPS_TAG, readPreviewPopups, writePreviewPopupLayout } from "@/lib/popupsRepo";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type Result = { ok: boolean; message: string };
type Command = "toggle" | "up" | "down" | "delete";
const unauthorized = { ok: false, message: "관리자 로그인이 필요합니다." };
const failed = { ok: false, message: "팝업을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };

function invalidate() {
  revalidateTag(POPUPS_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/admin/popups");
}

function resultFor(outcome: string) {
  if (outcome === "limit") return { ok: false, message: `켜진 팝업은 최대 ${MAX_HOME_POPUPS}개입니다. 다른 팝업을 끈 뒤 다시 시도해 주세요.` };
  if (outcome === "conflict") return { ok: false, message: "다른 곳에서 변경되었습니다. 새로고침 후 다시 시도해 주세요." };
  if (outcome === "required_image") return { ok: false, message: "PC 이미지와 이미지 대체텍스트를 입력해 주세요." };
  if (["saved", "moved", "deleted", "unchanged"].includes(outcome)) {
    invalidate();
    return { ok: true, message: outcome === "deleted" ? "팝업을 삭제했습니다." : "팝업을 저장했습니다." };
  }
  return failed;
}

const validId = (id: string) => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);

export async function savePopupLayout(entries: PopupPlacement[]): Promise<Result> {
  const preview = isAdminPreview();
  if (!preview && !await adminSession()) return unauthorized;
  if (!Array.isArray(entries) || !entries.length || entries.length > MAX_HOME_POPUPS) return failed;
  const layout: PopupPlacement[] = [];
  for (const entry of entries) {
    if (typeof entry?.id !== "string" || (!preview && !validId(entry.id)) ||
        typeof entry.version !== "string" || entry.version.length > 80 || !Number.isFinite(Date.parse(entry.version))) return failed;
    const position = popupPosition(entry.position);
    if (!position || layout.some(({ id }) => id === entry.id)) return failed;
    layout.push({ id: entry.id, version: entry.version, position });
  }
  try {
    if (preview) {
      const { rows } = await readPreviewPopups();
      if (layout.length !== rows.length || layout.some(({ id, version }) =>
        !rows.some((row) => row.id === id && row.updated_at === version))) return resultFor("conflict");
      await writePreviewPopupLayout(layout);
      return resultFor("saved");
    }
    const { data, error } = await createSupabaseAdminClient().rpc("set_home_popup_layout", { layout });
    if (error?.code === "PGRST202" || error?.code === "42883") {
      return { ok: false, message: "Supabase에 팝업 배치 마이그레이션을 적용한 뒤 저장할 수 있습니다." };
    }
    return error ? failed : resultFor(data);
  } catch {
    return failed;
  }
}

export async function changePopup(id: string, version: string, operation: Command, enabled?: boolean): Promise<Result> {
  if (!await adminSession()) return unauthorized;
  if (!validId(id) || !version || !["toggle", "up", "down", "delete"].includes(operation)) return failed;
  try {
    const { data, error } = await createSupabaseAdminClient().rpc("manage_home_popup", {
      operation, popup_id: id, expected_version: version, changes: { enabled },
    });
    return error ? failed : resultFor(data);
  } catch {
    return failed;
  }
}

function text(form: FormData, field: string, max: number) {
  const value = form.get(field);
  if (typeof value !== "string" || value.length > max || value.includes("\0")) throw new Error("Invalid input");
  return value.trim();
}

export async function savePopup(form: FormData): Promise<Result> {
  if (!await adminSession()) return unauthorized;

  let id, version, title, alt, link, starts, ends;
  try {
    id = text(form, "id", 36);
    version = text(form, "version", 80);
    title = text(form, "title", 120);
    alt = text(form, "alt", 500);
    const linkInput = text(form, "link", 1800);
    link = popupLink(linkInput);
    if (linkInput && !link) return { ok: false, message: "클릭 링크에는 /로 시작하는 내부 경로나 http(s) 주소를 입력해 주세요." };
    starts = popupDateBoundary(text(form, "starts", 10));
    ends = popupDateBoundary(text(form, "ends", 10), true);
    if (!title || !alt) return { ok: false, message: "관리용 이름과 이미지 대체텍스트를 입력해 주세요." };
    if (starts && ends && starts >= ends) return { ok: false, message: "종료일은 시작일과 같거나 이후여야 합니다." };
    if ((id && !validId(id)) || Boolean(id) !== Boolean(version)) return failed;
  } catch {
    return { ok: false, message: "입력값의 형식과 노출 기간을 확인해 주세요." };
  }

  let pcImage, mobileImage;
  try {
    [pcImage, mobileImage] = await Promise.all([prepareAdminWebp(form, "pc"), prepareAdminWebp(form, "mobile")]);
  } catch {
    return { ok: false, message: "이미지를 처리하지 못했습니다. JPG, PNG, WebP 또는 AVIF 파일을 확인해 주세요." };
  }
  if (!id && !pcImage) return resultFor("required_image");

  const popupId = id || crypto.randomUUID();
  const uploaded: string[] = [];
  try {
    const client = createSupabaseAdminClient();
    const bucket = client.storage.from("popup-images");
    const changes: Record<string, string | boolean | null> = {
      title, alt_text: alt, link_url: link?.href ?? null,
      open_in_new_tab: Boolean(link?.external && form.get("newTab") === "on"),
      starts_at: starts, ends_at: ends, enabled: form.get("enabled") === "on",
    };

    if (form.get("removeMobile") === "on") changes.image_mobile = null;
    for (const [field, image] of [["image_pc", pcImage], ["image_mobile", mobileImage]] as const) {
      if (!image) continue;
      const key = `${popupId}/${crypto.randomUUID()}.webp`;
      const { error } = await bucket.upload(key, image, { contentType: "image/webp", cacheControl: "31536000" });
      if (error) {
        if (uploaded.length) await bucket.remove(uploaded);
        return { ok: false, message: "이미지를 올리지 못했습니다. 잠시 후 다시 시도해 주세요." };
      }
      uploaded.push(key);
      changes[field] = bucket.getPublicUrl(key).data.publicUrl;
    }

    const { data, error } = await client.rpc("manage_home_popup", {
      operation: "save", popup_id: popupId, expected_version: version || null, changes,
    });
    if (!error && data !== "saved" && uploaded.length) await bucket.remove(uploaded);
    return error ? failed : resultFor(data);
  } catch {
    return failed;
  }
}
