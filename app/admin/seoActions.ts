"use server";

import { revalidatePath } from "next/cache";
import { SITE_URL } from "@/content/site";
import { isNumericColumnSlug } from "@/lib/adminColumnNumber";
import { adminSession, readAdminColumn } from "@/lib/adminColumnStore";
import { getPublishedColumns } from "@/lib/columnsRepo";
import { indexingPaths, requestIndexNow, revalidatePublicColumn } from "@/lib/indexing";
import { parseRedirectInput } from "@/lib/redirectPaths";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { automaticColumnSeo } from "@/lib/seo";

type Result = { ok: boolean; message: string };
const unauthorized = { ok: false, message: "관리자 로그인이 필요합니다." };
const failed = { ok: false, message: "변경 사항을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요." };
const path = "/admin/settings";

function input(form: FormData, key: string, max: number) {
  const value = form.get(key);
  if (typeof value !== "string" || value.length > max || value.includes("\0")) throw new Error("Invalid form input");
  return value.trim();
}

function validImage(value: string) {
  if (!value) return true;
  if (/[\\\p{Cc}]/u.test(value)) return false;
  try {
    const url = new URL(value, SITE_URL);
    return !url.username && !url.password &&
      ((value.startsWith("/") && !value.startsWith("//") && url.origin === SITE_URL) || value.startsWith("https://"));
  } catch {
    return false;
  }
}

export async function saveColumnSeo(id: string, _state: Result | null, form: FormData): Promise<Result> {
  const session = await adminSession();
  if (!session) return unauthorized;
  let version, slug, title, image, alt, keywords;
  try {
    version = input(form, "version", 80);
    slug = input(form, "slug", 80);
    title = input(form, "title", 180);
    image = input(form, "image", 1500);
    alt = input(form, "alt", 500);
    keywords = [...new Set(form.getAll("keywords").flatMap((entry) => typeof entry === "string" && entry.trim() ? [entry.trim()] : []))];
  } catch {
    return { ok: false, message: "입력한 값의 형식과 길이를 확인해 주세요." };
  }
  if (!validImage(image)) return { ok: false, message: "이미지 주소는 사이트 내부 경로나 https:// 주소를 사용해 주세요." };
  if (keywords.length > 30 || keywords.some((keyword) => keyword.length > 60 || keyword.includes("\0"))) {
    return { ok: false, message: "키워드는 30개까지, 각각 60자 이내로 입력해 주세요." };
  }

  try {
    const column = await readAdminColumn(session.client, id);
    if (!column || column.row.updated_at !== version) return { ok: false, message: "다른 곳에서 수정됨, 새로고침 필요" };

    const { row } = column;
    if (row.published_at || isNumericColumnSlug(row.slug)) {
      if (slug !== row.slug) return { ok: false, message: "발행 이력이 있거나 숫자로 정해진 주소는 변경할 수 없습니다." };
    } else {
      slug = slug.normalize("NFKC").toLowerCase();
      if (!/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(slug) || ["all", "category"].includes(slug)) {
        return { ok: false, message: "주소에는 문자와 숫자, 단어 사이의 하이픈을 사용해 주세요." };
      }
    }
    const { data, error } = await createSupabaseAdminClient().rpc("save_column_seo", {
      column_uuid: id, row_version: version, actor: session.account.user_id, new_slug: slug,
      seo_title: title || null, seo_description: automaticColumnSeo(row.data).description || null, seo_keywords: keywords,
      seo_image: image || null, seo_image_alt: alt || null, confirm_redirect: false,
    });
    if (error) return failed;
    if (data === "slug_taken") return { ok: false, message: "사용 중인 주소입니다. 다른 주소를 입력해 주세요." };
    if (data !== "saved") return { ok: false, message: "다른 곳에서 수정됨, 새로고침 필요" };

    if (row.status === "published") revalidatePublicColumn(row.slug, { index: true });
    revalidatePath(path);
    revalidatePath(`/admin/columns/${id}/edit`);
    return { ok: true, message: row.status === "published" ? "저장했습니다. 공개 칼럼에 반영했습니다." : "임시저장 칼럼의 설정을 저장했습니다." };
  } catch (error) {
    console.error("Column SEO save failed", error);
    return failed;
  }
}

export async function replayIndexNow(): Promise<Result> {
  if (!await adminSession()) return unauthorized;
  try {
    const columns = await getPublishedColumns();
    const targets = ["/", ...indexingPaths, ...columns.map(({ slug }) => `/column/${encodeURIComponent(slug)}`)];
    const result = await requestIndexNow(targets, true);
    revalidatePath(path);
    return result;
  } catch {
    return failed;
  }
}

export async function addRedirect(_state: Result | null, form: FormData): Promise<Result> {
  if (!await adminSession()) return unauthorized;
  let source, destination;
  try {
    const from = input(form, "source", 1600);
    const to = input(form, "destination", 1600);
    source = parseRedirectInput(from, [SITE_URL]);
    destination = parseRedirectInput(to, [SITE_URL], false);
  } catch {
    return failed;
  }
  if (!source || source === "/" || !destination || source === destination) {
    return { ok: false, message: "이전 주소와 새 주소를 서로 다른 사이트 경로로 입력해 주세요." };
  }
  try {
    const { data, error } = await createSupabaseAdminClient().rpc("add_seo_redirect", { source_path: source, target_path: destination });
    if (error) return failed;
    if (data !== "saved") return { ok: false, message: "이미 사용 중인 주소이거나 새 주소가 다른 곳으로 이동하는 주소입니다." };
    revalidatePath(path);
    return { ok: true, message: "301 주소 연결을 추가했습니다." };
  } catch {
    return failed;
  }
}

export async function removeRedirect(source: string): Promise<Result> {
  if (!await adminSession()) return unauthorized;
  try {
    const { data, error } = await createSupabaseAdminClient().from("redirects")
      .delete().eq("from_path", source).select("from_path").maybeSingle();
    if (error || !data) return failed;
    revalidatePath(path);
    return { ok: true, message: "주소 연결을 삭제했습니다." };
  } catch {
    return failed;
  }
}
