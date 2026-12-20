import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { inferQuestionTopic } from "./keywordClassify";
import { getGeoProviderStatuses } from "./providers";
import { clinicSourceStatuses } from "./clinics";
import { questionGaps, seoulDay, weekStart } from "./metrics";
import { geoRegions, type GeoBudget, type GeoClinic, type GeoColumnLink, type GeoJobSummary, type GeoMention, type GeoPrompt, type GeoResponse, type GeoResponseDetail, type GeoRun, type RegionKey } from "./measureTypes";

type QueryPage<T> = PromiseLike<{ data: T[] | null; error: PostgrestError | null }>;
export async function readGeoPages<T>(read: (from: number, to: number) => QueryPage<T>): Promise<T[]> {
  const rows: T[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await read(offset, offset + size - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows;
  }
}

export function isGeoMigrationError(error: unknown) {
  return ["42P01", "42703", "PGRST205", "PGRST202", "PGRST204"].includes((error as { code?: string } | null)?.code ?? "");
}
export function geoErrorMessage(error: unknown) {
  const message = String((error as { message?: unknown } | null)?.message ?? "");
  if (isGeoMigrationError(error)) return "Supabase에 0012_geo_radar_measure.sql을 적용해 주세요.";
  const messages: Record<string, string> = {
    GEO_RUN_ACTIVE: "이 지역의 측정이 진행 중입니다. 운영 현황에서 확인해 주세요.",
    GEO_BUDGET_EXHAUSTED: "월 예산 100%에 도달했습니다. 다음 달 또는 예산 변경 후 측정할 수 있습니다.",
    GEO_BUDGET_INSUFFICIENT: "남은 월 예산보다 첫 검색 요청 예상 비용이 큽니다. 운영 현황에서 예산을 확인해 주세요.",
    GEO_NO_PROVIDER: "AI API 키와 모델명을 연결해 주세요.", GEO_NO_QUESTIONS: "질문 관리에서 측정할 질문을 승인해 주세요.",
    GEO_PROVIDER_CONFIG: "Provider 모델과 비용 단가 설정을 확인해 주세요.", GEO_CLINIC_SYNC_ACTIVE: "이 지역의 병원 목록 수집이 진행 중입니다.",
    GEO_REVIEW_RESOLVED: "이미 검수한 항목입니다. 새로고침해 주세요.", GEO_CLINIC_MISMATCH: "병원 이름과 지점을 확인한 후 올바른 병원을 선택해 주세요.",
  };
  return messages[message] ?? "GEO 데이터를 처리하지 못했습니다. 연결 상태를 확인해 주세요.";
}

export async function geoRpc<T>(client: SupabaseClient, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await client.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export async function readGeoPrompts(db: SupabaseClient) {
  const prompts = await readGeoPages<GeoPrompt>((from, to) => db.from("geo_prompts").select("id,root_question_id,variant_id,column_id,question,treatment_slugs,modifier,intent,status,search_volume").order("id").range(from, to));
  return prompts.map((prompt) => {
    const inferred = inferQuestionTopic(prompt.question, prompt.treatment_slugs);
    return { ...prompt, treatment_slugs: inferred.treatmentSlugs, modifier: prompt.modifier ?? inferred.modifier };
  });
}

export async function readGeoClinics(db: SupabaseClient) {
  return readGeoPages<GeoClinic>((from, to) => db.from("geo_clinics").select("id,canonical_name,normalized_name,address,phone,latitude,longitude,district,website,source,aliases,excluded,is_glory").order("id").range(from, to));
}

export async function readRegionClinicIds(db: SupabaseClient, region: RegionKey) {
  const rows = await readGeoPages<{ clinic_id: string }>((from, to) => db.from("geo_region_clinics").select("clinic_id").eq("region_key", region).order("clinic_id").range(from, to));
  return rows.map((row) => row.clinic_id);
}

const responseFields = "id,run_id,prompt_id,provider,model,repeat_no,question,created_at,scored_at,glory_mentioned,glory_rank,glory_cited";
export async function readRunResponses(db: SupabaseClient, runId: string) {
  return readGeoPages<GeoResponse>((from, to) => db.from("geo_responses").select(responseFields).eq("run_id", runId).not("scored_at", "is", null).order("id").range(from, to));
}
export async function readRunMentions(db: SupabaseClient, runId: string) {
  return readGeoPages<GeoMention>((from, to) => db.from("geo_mentions").select("id,response_id,run_id,raw_name,rank,clinic_id,proposed_clinic_id,status,confidence,snippet,possible_glory").eq("run_id", runId).order("id").range(from, to));
}
export async function readResponseDetails(db: SupabaseClient, runId: string, promptIds: string[]) {
  if (!promptIds.length) return [];
  return readGeoPages<GeoResponseDetail>((from, to) => db.from("geo_responses").select(`${responseFields},raw_response,citation_urls,source_urls,input_tokens,output_tokens,web_search_count`).eq("run_id", runId).in("prompt_id", promptIds).not("scored_at", "is", null).order("provider").order("repeat_no").order("id").range(from, to));
}

export async function readGeoHistory(db: SupabaseClient, region: RegionKey) {
  // The raw text retention limit does not limit trend statistics.
  return readGeoPages<GeoResponse>((from, to) => db.from("geo_responses").select(`${responseFields},geo_audit_runs!inner(region_key)`).eq("geo_audit_runs.region_key", region).not("scored_at", "is", null).order("created_at").order("id").range(from, to));
}
export async function readGeoColumnLinks(db: SupabaseClient): Promise<GeoColumnLink[]> {
  type LinkRow = { prompt_id: string; column_id: string; column: { title: string; slug: string; published_at: string } };
  const rows = await readGeoPages<LinkRow>((from, to) => db.from("geo_prompt_columns").select("prompt_id,column_id,column:columns!inner(title,slug,published_at,status)").eq("column.status", "published").order("prompt_id").order("column_id").range(from, to).returns<LinkRow[]>());
  return rows.flatMap((row) => row.column.published_at ? [{ prompt_id: row.prompt_id, column_id: row.column_id, title: row.column.title, slug: row.column.slug, published_at: row.column.published_at }] : []);
}

export type PendingReview = GeoMention & { reviewId: string; question: string; provider: GeoResponse["provider"]; region: RegionKey };
export async function readPendingReviews(db: SupabaseClient, region: RegionKey) {
  type Row = { id: string; mention: GeoMention & { response: Pick<GeoResponse, "question" | "provider"> & { run: { region_key: RegionKey } } } };
  const rows = await readGeoPages<Row>((from, to) => db.from("geo_review_queue").select("id,mention:geo_mentions!inner(id,response_id,run_id,raw_name,rank,clinic_id,proposed_clinic_id,status,confidence,snippet,possible_glory,response:geo_responses!inner(question,provider,run:geo_audit_runs!inner(region_key)))").eq("status", "pending").eq("mention.response.run.region_key", region).order("created_at").order("id").range(from, to).returns<Row[]>());
  return rows.map(({ id, mention }): PendingReview => ({ ...mention, reviewId: id, question: mention.response.question, provider: mention.response.provider, region: mention.response.run.region_key }));
}

export type CostRow = { id: string; provider: GeoResponse["provider"]; model: string; amount_usd: number; input_tokens: number; output_tokens: number; web_search_count: number; cost_status: string; created_at: string };
export async function hasPendingClinicSync(db: SupabaseClient, region: RegionKey) {
  const { count, error } = await db.from("geo_jobs").select("id", { count: "exact", head: true }).eq("region_key", region).eq("kind", "clinic_sync").in("status", ["queued", "retry", "running"]);
  if (error) throw error;
  return Boolean(count);
}
export async function readOperations(db: SupabaseClient, region: RegionKey) {
  const monthStart = `${seoulDay(new Date()).slice(0, 7)}-01T00:00:00+09:00`;
  const [jobs, costs] = await Promise.all([
    db.from("geo_jobs").select("id,kind,region_key,provider,attempts,status,next_run_at,error,created_at").eq("region_key", region).order("created_at", { ascending: false }).limit(100).returns<GeoJobSummary[]>(),
    readGeoPages<CostRow>((from, to) => db.from("geo_cost_ledger").select("id,provider,model,amount_usd,input_tokens,output_tokens,web_search_count,cost_status,created_at").gte("created_at", monthStart).order("created_at", { ascending: false }).order("id").range(from, to)),
  ]);
  if (jobs.error) throw jobs.error;
  const queue = await Promise.all((["queued", "retry", "running", "failed", "completed"] as const).map(async (status) => {
    const { count, error } = await db.from("geo_jobs").select("id", { count: "exact", head: true }).eq("region_key", region).eq("status", status);
    if (error) throw error;
    return { status, count: count ?? 0 };
  }));
  return { jobs: jobs.data ?? [], costs, queue };
}

export type RadarBase = { status: "ready" | "migration" | "unavailable" | "preview"; prompts: GeoPrompt[]; runs: GeoRun[]; budget: GeoBudget | null; schedule: RegionKey };
export async function readRadarBase(db: SupabaseClient | null, region: RegionKey): Promise<RadarBase> {
  const empty = { prompts: [], runs: [], budget: null, schedule: "eonju" as const };
  if (!db) return { ...empty, status: "preview" };
  try {
    const [prompts, runs, budget, schedule] = await Promise.all([
      readGeoPrompts(db), db.from("geo_audit_runs").select("*").eq("region_key", region).order("created_at", { ascending: false }).limit(100).returns<GeoRun[]>(),
      geoRpc<GeoBudget>(db, "geo_budget_status"), db.from("geo_settings").select("value").eq("key", "schedule").maybeSingle<{ value: { region: RegionKey } }>(),
    ]);
    if (runs.error || schedule.error) throw runs.error ?? schedule.error;
    return { status: "ready", prompts, runs: runs.data ?? [], budget, schedule: schedule.data?.value.region ?? "eonju" };
  } catch (error) { return { ...empty, status: isGeoMigrationError(error) ? "migration" : "unavailable" }; }
}

export async function enqueueGeoRun(db: SupabaseClient, region: RegionKey, source: "manual" | "scheduled", key?: string) {
  const providers = getGeoProviderStatuses().filter((item) => item.status === "ready").map((item) => ({ provider: item.key, model: item.model }));
  if (!providers.length) throw new Error("GEO_NO_PROVIDER");
  return geoRpc<string>(db, "geo_start_run", { p_region: region, p_source: source, p_key: key ?? (source === "scheduled" ? `weekly:${weekStart(seoulDay(new Date()))}:${region}` : `manual:${crypto.randomUUID()}`), p_providers: providers });
}

// STEP 1 uses the most recent finished measurement in each region. Approved
// variations participate, and a measured miss is distinct from no measurement.
export async function readMeasurementMisses(authenticated: boolean) {
  if (!authenticated) return new Map<string, { misses: number; verified: number }>();
  try {
    const db = createSupabaseAdminClient();
    const [prompts, runs] = await Promise.all([
      readGeoPrompts(db),
      Promise.all(geoRegions.map(async (region) => {
        const { data, error } = await db.from("geo_audit_runs").select("id").eq("region_key", region.key).in("status", ["completed", "partial"]).order("created_at", { ascending: false }).limit(1).maybeSingle<{ id: string }>();
        if (error) throw error;
        return data?.id ?? null;
      })),
    ]);
    const responses = (await Promise.all(runs.flatMap((id) => id ? [readRunResponses(db, id)] : []))).flat();
    const gaps = questionGaps(prompts, responses);
    return new Map(gaps.map((gap) => [gap.prompt.variant_id ? `variant:${gap.prompt.variant_id}` : `root:${gap.prompt.root_question_id}`, { misses: gap.misses, verified: gap.verified }]));
  } catch { return new Map<string, { misses: number; verified: number }>(); }
}

export async function readRequestedPrompt(authenticated: boolean, id: string | undefined) {
  if (!authenticated || !id || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return null;
  try {
    const { data, error } = await createSupabaseAdminClient().from("geo_prompts").select("id,root_question_id,variant_id,column_id,question,treatment_slugs,modifier,intent,status,search_volume").eq("id", id).eq("status", "active").maybeSingle<GeoPrompt>();
    if (error || !data) return null;
    const inferred = inferQuestionTopic(data.question, data.treatment_slugs);
    return { ...data, treatment_slugs: inferred.treatmentSlugs, modifier: data.modifier ?? inferred.modifier };
  } catch { return null; }
}

export async function queueRegionClinics(db: SupabaseClient, region: RegionKey, districts: readonly string[]) {
  const sources = clinicSourceStatuses();
  const tasks: { source: string; district: string | null }[] = [];
  if (sources.hira) tasks.push({ source: "hira", district: null });
  if (sources.kakao) tasks.push(...(districts.length ? districts : [null]).map((district) => ({ source: "kakao", district })));
  if (!tasks.length) throw new Error("GEO_CLINIC_KEYS_MISSING");
  return geoRpc<number>(db, "geo_enqueue_clinics", { p_region: region, p_key: crypto.randomUUID(), p_tasks: tasks });
}
