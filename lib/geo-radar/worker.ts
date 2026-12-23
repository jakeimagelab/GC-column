import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clinicSourceStatuses, fetchHiraClinics, fetchKakaoClinics } from "./clinics";
import { extractClinicsWithTextAI } from "./aiText";
import { geoRpc, readGeoClinics } from "./measurementStore";
import { getGeoRegion, type GeoJob, type GeoProvider, type GeoProviderResult } from "./measureTypes";
import { GeoProviderError, getGeoProviderStatuses, runGeoProvider } from "./providers";

type WorkerOptions = {
  maxJobs?: number;
  providers?: GeoProvider[];
  sources?: string[];
  query?: typeof runGeoProvider;
};

export async function runGeoWorker(db: SupabaseClient, options: WorkerOptions = {}) {
  const providers = options.providers ?? getGeoProviderStatuses().filter((provider) => provider.status === "ready").map((provider) => provider.key);
  const available = clinicSourceStatuses();
  const sources = options.sources ?? Object.entries(available).filter(([, enabled]) => enabled).map(([source]) => source);
  const query = options.query ?? runGeoProvider;
  const results: { id: string; kind: GeoJob["kind"]; status: "completed" | "retry_or_failed" | "lease_changed" }[] = [];
  // Reserve enough function time for a large, paginated HIRA collection. No
  // request sleeps in the function; the database supplies the next-retry time.
  const start = Date.now();
  await geoRpc(db, "geo_purge_responses");
  for (let index = 0; index < (options.maxJobs ?? 24) && Date.now() - start < 80_000; index++) {
    const job = await geoRpc<GeoJob | null>(db, "geo_claim_job", { p_providers: providers, p_sources: sources });
    if (!job) break;
    const lease = { p_job: job.id, p_lease: job.lease_token };
    let usage: GeoProviderResult | undefined;
    let requestMade = false;
    try {
      if (job.kind === "ai_query") {
        if (!job.provider || !job.model || typeof job.payload.question !== "string") throw new GeoProviderError("측정 질문 또는 모델 정보가 없습니다.", false, undefined, false);
        requestMade = true;
        usage = await query(job.provider, job.payload.question, getGeoRegion(job.region_key), job.model);
        await geoRpc(db, "geo_complete_query", { ...lease, p_result: usage });
      } else if (job.kind === "extract") {
        const [response, clinics] = await Promise.all([
          db.from("geo_responses").select("raw_response").eq("id", job.response_id!).single<{ raw_response: string }>(),
          readGeoClinics(db),
        ]);
        if (response.error || !response.data) throw new Error("추출할 응답을 불러오지 못했습니다.");
        const mentions = await extractClinicsWithTextAI(db, response.data.raw_response, clinics);
        await geoRpc(db, "geo_complete_extract", { ...lease, p_mentions: mentions });
      } else if (job.kind === "score") {
        await geoRpc(db, "geo_complete_score", lease);
      } else {
        const region = getGeoRegion(job.region_key);
        const rows = job.payload.source === "hira" ? await fetchHiraClinics(region) : await fetchKakaoClinics(region, typeof job.payload.district === "string" ? job.payload.district : undefined);
        await geoRpc(db, "geo_complete_clinic_sync", { ...lease, p_clinics: rows });
      }
      results.push({ id: job.id, kind: job.kind, status: "completed" });
    } catch (error) {
      const providerError = error instanceof GeoProviderError ? error : null;
      // Only our sanitized adapter messages may reach the database. Raw provider
      // errors can include request headers, service keys or patient content.
      const safeClinicMessage = job.kind === "clinic_sync" && error instanceof Error && /^(심평원|카카오 로컬)/.test(error.message) ? error.message : undefined;
      try {
        await geoRpc(db, "geo_fail_job", { ...lease, p_message: providerError?.message ?? safeClinicMessage ?? "작업 처리 중 오류가 발생했습니다.",
          p_retryable: providerError?.retryable ?? true, p_usage: providerError?.usage ?? usage ?? null,
          p_request_made: providerError?.requestMade ?? requestMade });
        results.push({ id: job.id, kind: job.kind, status: "retry_or_failed" });
      } catch {
        // A concurrent invocation may have recovered the lease or committed the
        // response. Never overwrite a newer attempt or issue another paid call here.
        results.push({ id: job.id, kind: job.kind, status: "lease_changed" });
      }
    }
  }
  return results;
}
