"use server";

import sharp from "sharp";
import { revalidatePath, revalidateTag } from "next/cache";
import { adminSession } from "@/lib/adminColumnStore";
import { isAdminPreview } from "@/lib/adminPreview";
import { readSiteContent } from "@/lib/contentStore";
import { clinicHours } from "@/lib/site-info";
import { getSiteSettings, SEO_SETTINGS_TAG, writePreviewSettings } from "@/lib/siteSettings";
import { aiCrawlers, analyticsProviders, faviconSizes, siteSettingKeys, socialLinks, verificationProviders, type GeoSettings, type SiteSettingKey, type SiteSettings } from "@/lib/siteSettingsModel";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getText } from "@/content/site-content-types";

type Result = { ok: boolean; message: string };
class SettingsInputError extends Error {}

function input(form: FormData, key: string, max = 256) {
  const value = form.get(key);
  if (value === null) return "";
  if (typeof value !== "string" || value.length > max || /[\0\r](?!\n)/.test(value)) {
    throw new SettingsInputError("입력한 값의 길이와 형식을 확인해 주세요.");
  }
  return value.replaceAll("\r\n", "\n").trim();
}

function safeUrl(address: string) {
  if (!address) return "";
  try {
    const url = new URL(address);
    if (url.protocol === "https:" && !url.username && !url.password && !/[\\\p{Cc}]/u.test(address)) return url.href;
  } catch {
    // The field accepts an absolute HTTPS URL.
  }
  throw new SettingsInputError("연결 주소는 https://로 시작하는 URL을 입력해 주세요.");
}

function upload(form: FormData, name: string) {
  const file = form.get(name);
  if (!(file instanceof File) || !file.size) return;
  const mime = name === "favicon" ? ["image/png"] : ["image/png", "image/jpeg", "image/webp", "image/avif"];
  if (file.size > 1.9 * 1024 * 1024 || !mime.includes(file.type)) {
    throw new SettingsInputError(name === "favicon" ? "파비콘은 1.9MB 이하의 PNG를 선택해 주세요." : "공유 이미지는 1.9MB 이하의 PNG, JPG, WebP 또는 AVIF를 선택해 주세요.");
  }
  return file;
}

async function imageForm(form: FormData, current: SiteSettings["site"], preview: boolean) {
  const share = upload(form, "shareImage");
  const favicon = upload(form, "favicon");
  let shareImage = form.get("resetShareImage") === "on" ? "" : current.shareImage || "";
  let legacyIcon = form.get("resetFavicon") === "on" || favicon ? "" : current.favicon || "";
  let favicons = form.get("resetFavicon") === "on" ? {} : current.favicons ?? {};
  if (!share && !favicon) return { shareImage, favicon: legacyIcon, favicons };

  const version = crypto.randomUUID();
  const storage = preview ? null : createSupabaseAdminClient().storage.from("column-images");
  async function store(fileName: string, bytes: Buffer, contentType: string) {
    if (!storage) return `data:${contentType};base64,${bytes.toString("base64")}`;
    const path = `site/${version}/${fileName}`;
    const { error } = await storage.upload(path, bytes, { contentType, cacheControl: "31536000" });
    if (error) throw new Error("Site image upload failed");
    return storage.getPublicUrl(path).data.publicUrl;
  }

  let sharedBytes: Buffer | undefined;
  let icons: [number, Buffer][] = [];
  try {
    if (share) sharedBytes = await sharp(Buffer.from(await share.arrayBuffer()), { limitInputPixels: 16_000_000 }).rotate()
      .resize(1200, 630, { fit: "cover" }).flatten({ background: "#f7f3ee" }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    if (favicon) {
      const icon = sharp(Buffer.from(await favicon.arrayBuffer()), { limitInputPixels: 4_000_000 });
      const { format, width, height } = await icon.metadata();
      if (format !== "png" || width !== 512 || height !== 512) throw new SettingsInputError("파비콘은 512 × 512 픽셀 PNG를 선택해 주세요.");
      icons = await Promise.all(faviconSizes.map(async size => [size, await icon.clone().resize(size, size).png().toBuffer()] as [number, Buffer]));
    }
  } catch (error) {
    if (error instanceof SettingsInputError) throw error;
    throw new SettingsInputError("이미지 파일을 읽을 수 없습니다.");
  }
  if (sharedBytes) shareImage = await store("share.jpg", sharedBytes, "image/jpeg");
  if (icons.length) {
    favicons = Object.fromEntries(await Promise.all(icons.map(async ([size, bytes]) => [size, await store(`favicon-${size}.png`, bytes, "image/png")])));
    legacyIcon = "";
  }
  return { shareImage, favicon: legacyIcon, favicons };
}

async function collectSite(form: FormData, preview: boolean): Promise<SiteSettings["site"]> {
  const { site } = await getSiteSettings();
  const links = Object.fromEntries(socialLinks.map(([key]) => [key, safeUrl(input(form, key, 1500))]));
  const name = input(form, "name", 100);
  const description = input(form, "description", 160);
  const searchAllowed = form.get("searchAllowed") === "on";
  const images = await imageForm(form, site, preview);
  return { name, description, searchAllowed, links, ...images };
}

function collectSearch(form: FormData): SiteSettings["search"] {
  return Object.fromEntries([...verificationProviders, ...analyticsProviders].map(([key, , label]) => {
    const entered = input(form, key, 256);
    const code = key === "daum" ? entered.replace(/^#?DaumWebMasterTool:[ \t]*/i, "") : entered;
    const format = key === "ga4" ? /^G-[A-Z0-9]+$/ : key === "metaPixel" ? /^\d+$/ :
      key === "daum" ? /^[A-Za-z0-9=+/_:.-]{13,256}$/ : /^[\w=+/-]+$/;
    if (key === "daum" && entered && !format.test(code)) throw new SettingsInputError("다음에서 발급한 URL 인증키를 입력해 주세요.");
    if (code && !format.test(code)) throw new SettingsInputError(`${label} 코드를 확인해 주세요.`);
    return [key, { code, enabled: Boolean(code) && form.get(`${key}Enabled`) === "on" }];
  }));
}

async function collectGeo(form: FormData): Promise<GeoSettings> {
  const blockedPaths = [...new Set(input(form, "blockedPaths", 2500).split("\n").map(line => line.trim()).filter(Boolean))];
  if (blockedPaths.length > 40 || blockedPaths.some(path => !/^\/(?!\/)[^\s#?\\\p{Cc}]{0,199}$/u.test(path) || path === "/")) {
    throw new SettingsInputError("차단 경로는 /로 시작하는 내부 경로를 한 줄씩 입력해 주세요. 전체 차단은 검색 노출 스위치를 사용합니다.");
  }
  const profiles = input(form, "profiles", 2500).split("\n").map(line => {
    const value = line.trim();
    return /^\[[^\]]+\]$/.test(value) ? value : safeUrl(value);
  }).filter(Boolean).join("\n");
  const clinicPhone = input(form, "clinicPhone", 50);
  const experienceYears = input(form, "experienceYears", 2);
  const aiImageDailyLimit = input(form, "aiImageDailyLimit", 3);
  if (!/^\d{1,2}$/.test(experienceYears) || !/^\d{1,3}$/.test(aiImageDailyLimit) || Number(aiImageDailyLimit) > 200) {
    throw new SettingsInputError("경력 연차와 AI 이미지 하루 한도를 확인해 주세요.");
  }
  if (clinicPhone && !/^(?:\+?\d[\d\s()-]+|\[[^\]]+\])$/.test(clinicPhone)) throw new SettingsInputError("병원 전화번호를 확인해 주세요.");
  const content = await readSiteContent();
  const hours = Object.fromEntries(clinicHours.map(([day]) => {
    const value = input(form, `hours-${day}`, 60);
    if (value && value !== getText(content, `clinic.hours.${day}`) && !/^(?:휴무|휴진|(?:[01]\d|2[0-3]):[0-5]\d\s*[-–~]\s*(?:[01]\d|2[0-3]):[0-5]\d)$/.test(value)) {
      throw new SettingsInputError("진료 시간은 11:00–20:00 또는 휴무 형식으로 입력해 주세요.");
    }
    return [day, value];
  }));
  return {
    bots: Object.fromEntries(aiCrawlers.map(({ key }) => [key, form.get(`bot-${key}`) === "on"])),
    clinicName: input(form, "clinicName", 100), clinicAddress: input(form, "clinicAddress", 250), clinicPhone,
    doctorName: input(form, "doctorName", 80), doctorRole: input(form, "doctorRole", 100),
    experienceYears, aiImageDailyLimit, trustChips: input(form, "trustChips", 300), areaServed: input(form, "areaServed", 100),
    education: input(form, "education", 1500), career: input(form, "career", 2000), credentials: input(form, "credentials", 1500),
    profiles, introduction: input(form, "introduction", 2000), blockedPaths,
    ...(clinicHours.some(([day]) => hours[day] !== getText(content, `clinic.hours.${day}`)) ? { hours } : {}),
  };
}

export async function saveSettings(key: SiteSettingKey, _state: Result | null, form: FormData): Promise<Result> {
  const preview = isAdminPreview();
  if (!preview && !await adminSession()) return { ok: false, message: "관리자 로그인이 필요합니다." };
  if (!siteSettingKeys.includes(key)) return { ok: false, message: "설정 탭을 확인해 주세요." };

  try {
    const value = key === "site" ? await collectSite(form, preview) : key === "search" ? collectSearch(form) : await collectGeo(form);
    if (preview) await writePreviewSettings(key, value);
    else {
      const { error } = await createSupabaseAdminClient().from("site_settings")
        .upsert({ key, value, updated_at: new Date().toISOString() });
      if (error) throw error;
    }
    revalidateTag(SEO_SETTINGS_TAG, { expire: 0 });
    revalidatePath("/", "layout");
    for (const path of ["/robots.txt", "/sitemap.xml", "/llms.txt", "/llms-full.txt", "/rss.xml"]) revalidatePath(path);
    return { ok: true, message: preview ? "로컬 미리보기에 저장했습니다." : "사이트 설정을 저장했습니다." };
  } catch (error) {
    return { ok: false, message: error instanceof SettingsInputError ? error.message : "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}
