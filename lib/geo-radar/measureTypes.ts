import type { KeywordModifier } from "./types";

export const geoProviders = [
  { key: "openai", label: "ChatGPT", keyEnv: "OPENAI_API_KEY", modelEnv: "GEO_OPENAI_MODEL" },
  { key: "anthropic", label: "Claude", keyEnv: "ANTHROPIC_API_KEY", modelEnv: "GEO_ANTHROPIC_MODEL" },
  { key: "gemini", label: "Gemini", keyEnv: "GEMINI_API_KEY", modelEnv: "GEO_GEMINI_MODEL" },
  { key: "perplexity", label: "Perplexity", keyEnv: "PERPLEXITY_API_KEY", modelEnv: "GEO_PERPLEXITY_MODEL" },
] as const;

export type GeoProvider = typeof geoProviders[number]["key"];
export type ProviderStatus = typeof geoProviders[number] & { status: "ready" | "key_missing" | "model_missing"; model: string | null };
export const providerLabel = (key: GeoProvider) => geoProviders.find((provider) => provider.key === key)?.label ?? key;

export const seoulDistricts = ["종로구", "중구", "용산구", "성동구", "광진구", "동대문구", "중랑구", "성북구", "강북구", "도봉구", "노원구", "은평구", "서대문구", "마포구", "양천구", "강서구", "구로구", "금천구", "영등포구", "동작구", "관악구", "서초구", "강남구", "송파구", "강동구"];
export const geoRegions = [
  { key: "eonju", label: "언주역 1km", location: "서울 강남구 언주역 주변 1km", latitude: 37.507287, longitude: 127.033868, radius: 1000, districts: [] as string[] },
  { key: "gangnam", label: "강남권", location: "서울 강남구·서초구·송파구", latitude: 37.514575, longitude: 127.049555, radius: null, districts: ["강남구", "서초구", "송파구"] },
  { key: "seoul", label: "서울", location: "서울특별시", latitude: 37.566535, longitude: 126.977969, radius: null, districts: seoulDistricts },
] as const;
export type GeoRegion = typeof geoRegions[number];
export type RegionKey = GeoRegion["key"];
export const getGeoRegion = (key: string | undefined) => geoRegions.find((region) => region.key === key) ?? geoRegions[0];

export type GeoPrompt = {
  id: string; root_question_id: string | null; variant_id: string | null; column_id: string | null;
  question: string; treatment_slugs: string[]; modifier: KeywordModifier | null; intent: string | null;
  status: "active" | "inactive"; search_volume: number;
};

export type GeoClinic = {
  id: string; canonical_name: string; normalized_name: string; address: string; phone: string | null;
  latitude: number | null; longitude: number | null; district: string | null; website: string | null;
  source: "hira" | "kakao" | "manual" | "merged"; aliases: string[]; excluded: boolean; is_glory: boolean;
};

export type GeoMention = {
  id: string; response_id: string; run_id: string; raw_name: string; rank: number;
  clinic_id: string | null; proposed_clinic_id: string | null;
  status: "matched" | "review" | "ignored"; confidence: number; snippet: string; possible_glory: boolean;
};

export type GeoResponse = {
  id: string; run_id: string; prompt_id: string; provider: GeoProvider; model: string; repeat_no: number;
  question: string; created_at: string; scored_at: string | null; glory_mentioned: boolean | null;
  glory_rank: number | null; glory_cited: boolean;
};
export type GeoResponseDetail = GeoResponse & { raw_response: string; citation_urls: string[]; source_urls: string[]; input_tokens: number; output_tokens: number; web_search_count: number };

export type GeoRun = {
  id: string; region_key: RegionKey; source: "manual" | "scheduled"; status: "queued" | "running" | "completed" | "partial" | "failed";
  question_count: number; request_count: number; completed_count: number; failed_count: number;
  providers: GeoProvider[]; estimated_cost_usd: number; created_at: string; finished_at: string | null;
};
export type GeoJob = {
  id: string; kind: "ai_query" | "extract" | "score" | "clinic_sync"; run_id: string | null; prompt_id: string | null;
  provider: GeoProvider | null; model: string | null; repeat_no: number | null; payload: Record<string, unknown>;
  region_key: RegionKey; response_id: string | null; attempts: number; lease_token: string; status: "running";
};
export type GeoJobSummary = Pick<GeoJob, "id" | "kind" | "region_key" | "provider" | "attempts"> & {
  status: "queued" | "running" | "retry" | "completed" | "failed"; next_run_at: string; error: string | null; created_at: string;
};
export type GeoColumnLink = { prompt_id: string; column_id: string; title: string; slug: string; published_at: string };
export type GeoBudget = { spent: number; limit: number; project_limit: number; global_limit: number; warning_ratio: number };
export type GeoPricing = { input_per_million: number; output_per_million: number; web_search: number };
export type GeoProviderResult = {
  provider: GeoProvider; model: string; raw_response: string; citation_urls: string[]; source_urls: string[];
  citations: unknown[]; input_tokens: number; output_tokens: number; web_search_count: number;
  reported_cost_usd?: number; request_parameters: Record<string, unknown>;
};
