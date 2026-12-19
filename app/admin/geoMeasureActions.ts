"use server";

import { revalidatePath } from "next/cache";
import { adminSession } from "@/lib/adminColumnStore";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { clinicSourceStatuses, isOtherGloryBranch, normalizeAddress, normalizeClinicName, normalizePhone } from "@/lib/geo-radar/clinics";
import { geoRegions, type RegionKey } from "@/lib/geo-radar/measureTypes";
import { enqueueGeoRun, geoErrorMessage, geoRpc, queueRegionClinics } from "@/lib/geo-radar/measurementStore";

type ActionResult = { ok: boolean; message: string; runId?: string };
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

async function staff() {
  const session = await adminSession();
  if (!session) throw new Error("GEO_ADMIN_REQUIRED");
  return { db: createSupabaseAdminClient(), actor: session.account.user_id };
}
const validRegion = (key: string) => geoRegions.find((region) => region.key === key);
const invalid = (): ActionResult => ({ ok: false, message: "입력 내용을 확인해 주세요." });
function failed(error: unknown): ActionResult {
  if (error instanceof Error && error.message === "GEO_ADMIN_REQUIRED") return { ok: false, message: "관리자 로그인이 필요합니다." };
  return { ok: false, message: geoErrorMessage(error) };
}
function refreshed(message: string): ActionResult {
  revalidatePath("/admin/geo"); revalidatePath("/admin/columns/new");
  return { ok: true, message };
}

export async function startRadarMeasurement(region: RegionKey): Promise<ActionResult> {
  try {
    if (!validRegion(region)) return invalid();
    const { db } = await staff();
    const runId = await enqueueGeoRun(db, region, "manual");
    return { ...refreshed("측정 작업을 등록했습니다. 운영 현황에서 진행 상황을 확인할 수 있습니다."), runId };
  } catch (error) { return failed(error); }
}

export async function collectRegionClinics(region: RegionKey): Promise<ActionResult> {
  try {
    const scope = validRegion(region);
    if (!scope) return invalid();
    const { db } = await staff();
    const sources = clinicSourceStatuses();
    if (!sources.hira && !sources.kakao) return { ok: false, message: "심평원 또는 카카오 로컬 API 키를 연결해 주세요." };
    const count = await queueRegionClinics(db, scope.key, scope.districts);
    return refreshed(`지역 병원 수집 작업 ${count}건을 등록했습니다.`);
  } catch (error) { return failed(error); }
}

export async function addRadarClinicAlias(id: string, alias: string): Promise<ActionResult> {
  try {
    if (!uuid.test(id) || typeof alias !== "string" || alias.trim().length < 2 || alias.length > 120) return invalid();
    const { db } = await staff();
    const { data, error } = await db.from("geo_clinics").select("is_glory").eq("id", id).maybeSingle<{ is_glory: boolean }>();
    if (error || !data) return invalid();
    if (data.is_glory && isOtherGloryBranch(alias)) return { ok: false, message: "다른 지점을 글로리의원 별칭으로 등록할 수 없습니다." };
    await geoRpc(db, "geo_add_clinic_alias", { p_clinic: id, p_alias: alias.trim() });
    return refreshed("별칭을 저장했습니다.");
  } catch (error) { return failed(error); }
}

export async function excludeRadarClinic(id: string, excluded: boolean): Promise<ActionResult> {
  try {
    if (!uuid.test(id) || typeof excluded !== "boolean") return invalid();
    const { db } = await staff();
    const { data, error } = await db.from("geo_clinics").update({ excluded }).eq("id", id).eq("is_glory", false).select("id").maybeSingle();
    if (error || !data) return invalid();
    return refreshed(excluded ? "병원을 제외했습니다." : "병원을 다시 포함했습니다.");
  } catch (error) { return failed(error); }
}

export async function resolveRadarReview(reviewId: string, clinicId: string | null, ignore: boolean, newClinic?: { name: string; address: string; phone: string }): Promise<ActionResult> {
  try {
    if (!uuid.test(reviewId) || typeof ignore !== "boolean" || (clinicId !== null && !uuid.test(clinicId))) return invalid();
    const { db, actor } = await staff();
    let record: Record<string, unknown> | null = null;
    if (!ignore && !clinicId && newClinic) {
      const { name, address, phone } = newClinic;
      if (typeof name !== "string" || typeof address !== "string" || typeof phone !== "string" || !name.trim() || !address.trim() || name.length > 120 || address.length > 300 || phone.length > 30) return invalid();
      const normalizedName = normalizeClinicName(name), addressKey = normalizeAddress(address), phoneKey = normalizePhone(phone);
      record = { canonical_name: name.trim(), normalized_name: normalizedName, address: address.trim(), address_key: addressKey,
        phone: phone.trim() || null, phone_key: phoneKey, source: "manual", source_id: `${normalizedName}|${addressKey}|${phoneKey}`,
        district: address.match(/서울(?:시|특별시)?\s+([가-힣]+구)/u)?.[1] ?? null };
    }
    if (!ignore && !clinicId && !record) return invalid();
    await geoRpc(db, "geo_resolve_review", { p_review: reviewId, p_clinic: clinicId, p_ignore: ignore, p_actor: actor, p_new_clinic: record });
    return refreshed("검수 결과를 저장했습니다. 순위와 추이에 반영됩니다.");
  } catch (error) { return failed(error); }
}

export async function saveRadarBudget(project: number, global: number): Promise<ActionResult> {
  try {
    if (![project, global].every((value) => Number.isFinite(value) && value >= 0 && value <= 100000)) return invalid();
    const { db } = await staff();
    await geoRpc(db, "geo_set_budget", { p_limit: project, p_global: global });
    return refreshed("월 예산을 저장했습니다.");
  } catch (error) { return failed(error); }
}

export async function saveRadarSchedule(region: RegionKey): Promise<ActionResult> {
  try {
    if (!validRegion(region)) return invalid();
    const { db } = await staff();
    const { error } = await db.from("geo_settings").update({ value: { region }, updated_at: new Date().toISOString() }).eq("key", "schedule");
    if (error) throw error;
    return refreshed("매주 월요일 오전 6시 측정 지역을 저장했습니다.");
  } catch (error) { return failed(error); }
}
