import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connection } from "next/server";
import { cache } from "react";
import initialPage from "@/content/promo-initial.json";
import { getText, type SiteContent } from "@/content/site-content-types";
import type { PromoContact } from "@/components/promo/PromoPage";
import { isAdminPreview } from "./adminPreview";
import { publicPromo, withTabDefaults, type PromoData } from "./promo";
import { SITE_URL } from "./site";
import { getClinicAddress } from "./site-info";
import { createSupabaseAdminClient } from "./supabase/admin";
import { getSupabaseConfig } from "./supabase/config";
import { createSupabasePublicClient } from "./supabase/server";

type PromoRecord = { data: PromoData; published: boolean; updated_at: string };
export type PromoState = {
  data: PromoData;
  published: boolean;
  /** The last save; null while only the first values exist. */
  savedAt: string | null;
  /** False until 0016_promo_page.sql has been run. */
  ready: boolean;
};

const columns = "data,published,updated_at";
const previewPath = join(tmpdir(), `glory-promo-page-${createHash("sha256").update(process.cwd()).digest("hex").slice(0, 12)}.json`);
/** Saved photos live in the same public bucket as the event list's pictures. */
export const PROMO_BUCKET = "promotion-images";
// PostgREST says PGRST205 and Postgres 42P01 for a table that is not there yet.
const tableMissing = (code?: string) => code === "PGRST205" || code === "42P01";

export function isPromoPhoto(photo: string) {
  if (isAdminPreview() && /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(photo)) return true;
  const config = getSupabaseConfig();
  if (!config) return false;
  const base = `${config.url.replace(/\/$/, "")}/storage/v1/object/public/${PROMO_BUCKET}/promo/`;
  return photo.startsWith(base) && /^[a-f0-9-]{36}\.webp$/.test(photo.slice(base.length));
}

async function readPreview(): Promise<PromoRecord | null> {
  try {
    return JSON.parse(await readFile(previewPath, "utf8")) as PromoRecord;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return null;
  }
}

export async function writePreviewPromo(update: (current: PromoRecord | null) => PromoRecord | null) {
  if (!isAdminPreview()) throw new Error("Promo preview is only available in development");
  const next = update(await readPreview());
  if (!next) return null;
  const temporary = `${previewPath}-${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(next), { mode: 0o600 });
  await rename(temporary, previewPath);
  return next;
}

function forPatients(saved: PromoRecord): PromoRecord | null {
  const data = publicPromo(withTabDefaults(saved.data));
  return data && { ...saved, data };
}

/** What patients get: the saved page without its hidden tabs, or null while it is private. */
export const getPublicPromo = cache(async (): Promise<PromoRecord | null> => {
  await connection();
  if (isAdminPreview()) {
    const saved = await readPreview();
    return saved?.published ? forPatients(saved) : null;
  }
  const client = createSupabasePublicClient();
  if (!client) return null;
  const { data, error } = await client.from("promo_page").select(columns).eq("id", 1).eq("published", true).maybeSingle<PromoRecord>();
  if (error && !tableMissing(error.code)) console.error("Promo page read failed", error.code);
  return data && forPatients(data);
});

// Callers have checked the current user's admin membership.
export async function getAdminPromo(): Promise<PromoState> {
  const first = { data: initialPage as PromoData, published: false, savedAt: null };
  let saved: PromoRecord | null;
  if (isAdminPreview()) saved = await readPreview();
  else {
    const { data, error } = await createSupabaseAdminClient().from("promo_page").select(columns).eq("id", 1).maybeSingle<PromoRecord>();
    if (tableMissing(error?.code)) return { ...first, ready: false };
    if (error) throw new Error("Could not read the promo page", { cause: error });
    saved = data;
  }
  return saved ? { data: withTabDefaults(saved.data), published: saved.published, savedAt: saved.updated_at, ready: true } : { ...first, ready: true };
}

export function promoContact(content: SiteContent): PromoContact {
  return {
    homeUrl: SITE_URL,
    kakaoUrl: getText(content, "common.quick.kakaoUrl").trim(),
    reserveUrl: getText(content, "common.quick.reserveUrl").trim(),
    phone: getText(content, "common.clinic.phone").trim(),
    // The mockup's footer leaves out the "(논현동)" at the end.
    address: getClinicAddress(content).replace(/\s*\([^)]*\)$/, ""),
    doctor: [getText(content, "doctor.jobTitle"), getText(content, "doctor.name")].filter(Boolean).join(" "),
  };
}
