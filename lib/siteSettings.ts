import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { getText, type SiteContent } from "@/content/site-content-types";
import { clinicHours, getClinicAddress } from "./site-info";
import { isAdminPreview } from "./adminPreview";
import { createSupabaseAdminClient } from "./supabase/admin";
import { createSupabasePublicClient } from "./supabase/server";
import { getSupabaseConfig } from "./supabase/config";
import { approvedSetting, siteSettingKeys, socialLinks, type GeoSettings, type SiteBasics, type SiteSettingKey, type SiteSettings, type SearchSettings } from "./siteSettingsModel";
import { DEFAULT_AI_IMAGE_DAILY_LIMIT, doctorExperienceYears } from "./clinicProfile";

type LegacySeo = { google?: string; naver?: string; bing?: string; gaId?: string; defaultOgImage?: string; titleSuffix?: string; favicon?: string };
type Stored = Partial<SiteSettings> & { seo?: LegacySeo };
type Row = { key: keyof Stored; value: SiteBasics | SearchSettings | GeoSettings | LegacySeo };

export const SEO_SETTINGS_TAG = "site-seo";
export const DEFAULT_SITE_NAME = "강남 피부과 글로리의원";
const previewPath = join(tmpdir(), `glory-settings-${createHash("sha256").update(process.cwd()).digest("hex").slice(0, 12)}`);

async function readPreviewSettings() {
  const defaults: SiteSettings = {
    site: {},
    search: { naver: { code: "17a0123456786edb11", enabled: true } },
    geo: {},
  };
  return Object.fromEntries(await Promise.all(siteSettingKeys.map(async key => {
    try {
      return [key, JSON.parse(await readFile(join(previewPath, `${key}.json`), "utf8"))];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      return [key, defaults[key]];
    }
  }))) as SiteSettings;
}

export async function writePreviewSettings<K extends SiteSettingKey>(key: K, value: SiteSettings[K]) {
  if (!isAdminPreview()) throw new Error("Preview settings are only available in local development");
  await mkdir(previewPath, { recursive: true, mode: 0o700 });
  const temporary = join(previewPath, `${key}-${randomUUID()}.tmp`);
  await writeFile(temporary, JSON.stringify(value), { mode: 0o600 });
  await rename(temporary, join(previewPath, `${key}.json`));
}

const readSettings = unstable_cache(async (projectUrl: string, privateRead: boolean): Promise<Stored> => {
  const client = privateRead ? createSupabaseAdminClient() : createSupabasePublicClient();
  if (!projectUrl || !client) return {};
  const { data, error } = await client.from("site_settings").select("key,value").in("key", [...siteSettingKeys, "seo"]).returns<Row[]>();
  if (error) {
    console.error("Site settings read failed", error.code);
    return {};
  }
  return Object.fromEntries((data ?? []).map(row => [row.key, row.value]));
}, [SEO_SETTINGS_TAG, "v2"], { tags: [SEO_SETTINGS_TAG], revalidate: 300 });

export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  if (isAdminPreview()) return readPreviewSettings();
  const config = getSupabaseConfig();
  const stored = config ? await readSettings(config.url, Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())) : {};
  const legacy = stored.seo ?? {};
  const priorConnection = (code?: string) => code ? { code, enabled: true } : undefined;
  return {
    site: {
      name: legacy.titleSuffix,
      shareImage: legacy.defaultOgImage,
      favicon: legacy.favicon,
      ...stored.site,
    },
    search: {
      google: priorConnection(legacy.google),
      naver: priorConnection(legacy.naver),
      bing: priorConnection(legacy.bing),
      ga4: priorConnection(legacy.gaId),
      ...stored.search,
    },
    geo: stored.geo ?? {},
  };
});

export function readGeoProfile(content: SiteContent, geo: GeoSettings, safe = false) {
  const profile = {
    clinicName: geo.clinicName ?? getText(content, "common.brand.name"),
    clinicAddress: geo.clinicAddress ?? getClinicAddress(content),
    clinicPhone: geo.clinicPhone ?? getText(content, "common.clinic.phone"),
    doctorName: geo.doctorName ?? getText(content, "doctor.name"),
    doctorRole: geo.doctorRole ?? getText(content, "doctor.jobTitle"),
    experienceYears: geo.experienceYears && /^\d{1,2}$/.test(geo.experienceYears) ? geo.experienceYears : doctorExperienceYears(content),
    trustChips: geo.trustChips ?? getText(content, "column.detail.trustChips"),
    areaServed: geo.areaServed ?? getText(content, "clinic.areaServed"),
    aiImageDailyLimit: geo.aiImageDailyLimit && /^\d{1,3}$/.test(geo.aiImageDailyLimit) ? geo.aiImageDailyLimit : String(DEFAULT_AI_IMAGE_DAILY_LIMIT),
    education: geo.education ?? getText(content, "doctor.education"),
    career: geo.career ?? getText(content, "doctor.careers"),
    credentials: geo.credentials ?? [getText(content, "doctor.associations"), getText(content, "doctor.licenses")].filter(Boolean).join("\n"),
    profiles: geo.profiles ?? getText(content, "doctor.sameAs"),
    introduction: geo.introduction ?? [1, 2, 3].map(index => getText(content, `seo.llms.intro.${index}`)).filter(Boolean).join("\n"),
  };
  return safe ? Object.fromEntries(Object.entries(profile).map(([key, value]) => [key, approvedSetting(value) ?? ""])) as typeof profile : profile;
}

export function applyPublicProfile(content: SiteContent, settings: SiteSettings): SiteContent {
  const geo = readGeoProfile(content, settings.geo, true);
  const values: Record<string, string | undefined> = {
    "common.brand.name": geo.clinicName || undefined,
    "common.clinic.phone": geo.clinicPhone || undefined,
    "common.clinic.address": geo.clinicAddress || undefined,
    "clinic.address.street": settings.geo.clinicAddress === undefined ? undefined : geo.clinicAddress || undefined,
    "clinic.address.detail": settings.geo.clinicAddress === undefined || !geo.clinicAddress ? undefined : "",
    "doctor.name": geo.doctorName || undefined,
    "doctor.jobTitle": geo.doctorRole || undefined,
    "doctor.experienceYears": geo.experienceYears,
    "column.detail.trustChips": geo.trustChips,
    "clinic.areaServed": geo.areaServed,
    "home.doctor.years": getText(content, "home.doctor.years").replace(/(?:\{years\}|\d+)(?=(?:\*\*)?년)/, geo.experienceYears),
    "column.doctor.description": getText(content, "column.doctor.description").replace(/(?:\{years\}|\d+)(?=(?:\*\*)?년)/, geo.experienceYears),
    // Doctor profile page copy: every {years} follows the same experience setting.
    "doctor.philosophyBody": getText(content, "doctor.philosophyBody").replaceAll("{years}", geo.experienceYears),
    "doctor.greetingBody": getText(content, "doctor.greetingBody").replaceAll("{years}", geo.experienceYears),
    "doctor.education": geo.education,
    "doctor.alumniOf": settings.geo.education === undefined ? undefined : geo.education,
    "doctor.careers": geo.career,
    "doctor.associations": settings.geo.credentials === undefined ? undefined : geo.credentials,
    "doctor.licenses": settings.geo.credentials === undefined ? undefined : "",
    "doctor.sameAs": geo.profiles,
  };
  for (const [key] of socialLinks) {
    const contentKey = key === "naverBooking" ? "common.quick.reserveUrl" : `clinic.sameAs.${key}`;
    values[contentKey] = settings.site.links?.[key] ?? undefined;
  }
  if (settings.geo.hours) {
    const days = ["월", "화", "수", "목", "금", "토", "일"];
    const hours = settings.geo.hours;
    for (const [day] of clinicHours) values[`clinic.hours.${day}`] = hours[day];
    values["home.location.hours"] = clinicHours.map(([day], index) => `${days[index]} ${hours[day] || "휴무"}`).join(" · ");
  }
  return {
    ...content,
    ...Object.fromEntries(Object.entries(values).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, { type: "text", value }]],
    )),
  };
}
