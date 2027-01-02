import "server-only";
import { aiErrorKind, aiErrorMessage, aiErrorRetryable } from "@/lib/ai/errors";
import { geoProviders, type GeoProvider, type GeoProviderResult, type GeoRegion, type ProviderStatus } from "./measureTypes";

type JsonObject = Record<string, unknown>;
type Fetcher = typeof fetch;
const timeoutMs = 60_000;
// Claude's thinking and its search calls count toward max_tokens, so 2,400 cut
// answers short. The worker stops starting jobs at 80 s and the route allows
// 300 s, which leaves room for one request of this length.
const claude = { maxTokens: 8000, effort: "medium", timeoutMs: 150_000 };
const seoulLocation = { type: "approximate", country: "KR", city: "Seoul", region: "Seoul", timezone: "Asia/Seoul" };

export function getGeoProviderStatuses(env: NodeJS.ProcessEnv = process.env): ProviderStatus[] {
  return geoProviders.map((definition) => {
    const key = env[definition.keyEnv]?.trim();
    const model = env[definition.modelEnv]?.trim() || null;
    return { ...definition, model, status: !key ? "key_missing" : !model ? "model_missing" : "ready" };
  });
}

export class GeoProviderError extends Error {
  readonly retryable: boolean;
  readonly usage?: GeoProviderResult;
  readonly requestMade: boolean;

  constructor(message: string, retryable = true, usage?: GeoProviderResult, requestMade = true) {
    super(message);
    this.retryable = retryable;
    this.usage = usage;
    this.requestMade = requestMade;
  }
}

function object(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : {};
}
function records(value: unknown): JsonObject[] {
  return Array.isArray(value) ? value.map(object) : [];
}
function number(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : 0;
}
function string(value: unknown) { return typeof value === "string" ? value : ""; }
export function publicUrls(values: unknown[]) {
  const result = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string") continue;
    try {
      const url = new URL(value);
      if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) result.add(url.href);
    } catch { /* Providers occasionally return malformed citations. */ }
  }
  return Array.from(result);
}

function messageParts(output: JsonObject[]) {
  return output.flatMap((item) => item.type === "message" ? records(item.content) : []);
}

async function requestJson(fetcher: Fetcher, url: string, headers: Record<string, string>, body: JsonObject, label: string, timeout = timeoutMs) {
  let response: Response;
  try {
    response = await fetcher(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(timeout) });
  } catch {
    throw new GeoProviderError(`${label} 연결 또는 응답 시간 초과`);
  }
  if (!response.ok && label === "Claude") {
    const kind = aiErrorKind(response.status, await response.json().catch(() => null));
    throw new GeoProviderError(`${label}: ${aiErrorMessage(kind)} (HTTP ${response.status})`, aiErrorRetryable(kind) && (response.status === 408 || response.status === 429 || response.status >= 500));
  }
  if (!response.ok) throw new GeoProviderError(`${label} 요청 실패 (HTTP ${response.status})`, response.status === 408 || response.status === 429 || response.status >= 500);
  try { return object(await response.json()); }
  catch { throw new GeoProviderError(`${label} 응답 형식을 확인할 수 없습니다.`); }
}

function normalizeResponses(provider: "openai" | "perplexity", model: string, data: JsonObject, request: JsonObject): GeoProviderResult {
  const output = records(data.output);
  const parts = messageParts(output);
  const annotations = parts.flatMap((part) => records(part.annotations));
  const searchCalls = output.filter((item) => item.type === "web_search_call" || item.type === "search_results" || item.type === "web_search");
  const searchSources = searchCalls.flatMap((item) => [...records(object(item.action).sources), ...records(item.results)]);
  const declaredCitations = Array.isArray(data.citations) ? data.citations : [];
  const raw = parts.map((part) => string(part.text)).filter(Boolean).join("\n") || string(data.output_text);
  // Agent API answers commonly use [1], [2] references to search_results IDs.
  const citedIds = new Set(Array.from(raw.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g), (match) => match[1].split(/\s*,\s*/)).flat());
  const citedResults = provider === "perplexity" ? searchSources.filter((item) => citedIds.has(String(item.id))) : [];
  const citationUrls = publicUrls([...annotations.map((item) => item.url), ...declaredCitations.map((item) => typeof item === "string" ? item : object(item).url), ...citedResults.map((item) => item.url)]);
  const usage = object(data.usage);
  const toolsUsed = object(usage.tool_calls_details);
  const reportedCost = object(usage.cost).total_cost;
  return {
    provider, model: string(data.model) || model, raw_response: raw,
    citations: [...annotations, ...declaredCitations, ...citedResults], citation_urls: citationUrls,
    source_urls: publicUrls([...citationUrls, ...searchSources.map((item) => item.url)]),
    input_tokens: number(usage.input_tokens), output_tokens: number(usage.output_tokens),
    web_search_count: searchCalls.length || number(toolsUsed.web_search),
    reported_cost_usd: provider === "perplexity" && typeof reportedCost === "number" && Number.isFinite(reportedCost) && reportedCost >= 0 ? reportedCost : undefined,
    request_parameters: request,
  };
}

async function resolveGoogleGroundingUrls(urls: unknown[], fetcher: Fetcher) {
  const result = new Map<string, string>();
  const redirects = publicUrls(urls).filter((value) => {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "vertexaisearch.cloud.google.com" && !url.port && url.pathname.startsWith("/grounding-api-redirect/");
  }).slice(0, 30);
  // Read the provider's own redirect header only. Never follow it to a clinic
  // website, crawl pages or invent an original URL when it is unavailable.
  await Promise.all(redirects.map(async (url) => {
    try {
      const response = await fetcher(url, { method: "GET", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(3500) });
      if (response.status >= 300 && response.status < 400) {
        const resolved = publicUrls([response.headers.get("location")])[0];
        if (resolved) result.set(url, resolved);
      }
      await response.body?.cancel();
    } catch { /* The provider's original citation remains available. */ }
  }));
  return (values: unknown[]) => publicUrls(publicUrls(values).flatMap((url) => result.has(url) ? [result.get(url), url] : [url]));
}

export async function runGeoProvider(provider: GeoProvider, question: string, region: GeoRegion, model: string, fetcher: Fetcher = fetch): Promise<GeoProviderResult> {
  const definition = getGeoProviderStatuses().find((item) => item.key === provider)!;
  if (definition.status !== "ready") throw new GeoProviderError(`${definition.label} ${definition.status === "key_missing" ? "키 없음" : "모델 미설정"}`, false, undefined, false);
  const key = process.env[definition.keyEnv]!.trim();
  // Keep the question unchanged. Each provider receives the same regional context without the clinic's name.
  const input = `${question.trim()}\n\n사용자 위치: ${region.location}. 웹 검색을 사용하여 답변하고 출처를 표시해 주세요.`;
  const params = { region: region.key, input, web_search: true, max_output_tokens: 2400 };
  let data: JsonObject;
  let result: GeoProviderResult;
  if (provider === "openai") {
    const location = { ...seoulLocation, city: "Gangnam-gu" };
    data = await requestJson(fetcher, "https://api.openai.com/v1/responses", { Authorization: `Bearer ${key}` }, {
      model, input, tools: [{ type: "web_search", user_location: location }], tool_choice: "required",
      max_output_tokens: 2400, max_tool_calls: 5, include: ["web_search_call.action.sources"], store: false,
    }, definition.label);
    result = normalizeResponses(provider, model, data, { ...params, user_location: location, max_tool_calls: 5 });
  } else if (provider === "perplexity") {
    data = await requestJson(fetcher, "https://api.perplexity.ai/v1/agent", { Authorization: `Bearer ${key}` }, {
      model, input, tools: [{ type: "web_search" }], tool_choice: "required", language_preference: "ko", max_output_tokens: 2400, max_steps: 5,
    }, definition.label);
    result = normalizeResponses(provider, model, data, { ...params, api: "Agent API", max_steps: 5 });
  } else if (provider === "anthropic") {
    data = await requestJson(fetcher, "https://api.anthropic.com/v1/messages", { "x-api-key": key, "anthropic-version": "2023-06-01" }, {
      model, max_tokens: claude.maxTokens, output_config: { effort: claude.effort }, messages: [{ role: "user", content: input }],
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 5, user_location: seoulLocation }],
    }, definition.label, claude.timeoutMs);
    const content = records(data.content);
    const citations = content.flatMap((part) => records(part.citations));
    const sources = content.filter((part) => part.type === "web_search_tool_result").flatMap((part) => records(part.content));
    const citationUrls = publicUrls(citations.map((item) => item.url));
    const usage = object(data.usage);
    result = { provider, model: string(data.model) || model, raw_response: content.filter((part) => part.type === "text").map((part) => string(part.text)).join("\n"),
      citations, citation_urls: citationUrls, source_urls: publicUrls([...citationUrls, ...sources.map((item) => item.url)]),
      input_tokens: number(usage.input_tokens) + number(usage.cache_creation_input_tokens) + number(usage.cache_read_input_tokens), output_tokens: number(usage.output_tokens),
      web_search_count: number(object(usage.server_tool_use).web_search_requests) || content.filter((part) => part.type === "server_tool_use" && part.name === "web_search").length,
      request_parameters: { ...params, max_output_tokens: claude.maxTokens, effort: claude.effort, user_location: seoulLocation, tool_version: "web_search_20250305", max_uses: 5 } };
    if (data.stop_reason === "max_tokens") throw new GeoProviderError("Claude 답변이 길이 한도에서 잘렸습니다.", true, result);
    if ((data.stop_reason && data.stop_reason !== "end_turn") || !sources.length) throw new GeoProviderError("Claude 웹 검색 결과가 완료되지 않았습니다.", true, result);
  } else {
    data = await requestJson(fetcher, `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.replace(/^models\//, ""))}:generateContent`, { "x-goog-api-key": key }, {
      contents: [{ role: "user", parts: [{ text: input }] }], tools: [{ google_search: {} }], generationConfig: { maxOutputTokens: 2400 },
    }, definition.label);
    const candidate = records(data.candidates)[0] ?? {};
    const grounding = object(candidate.groundingMetadata);
    const chunks = records(grounding.groundingChunks);
    const supports = records(grounding.groundingSupports);
    const cited = new Set(supports.flatMap((support) => Array.isArray(support.groundingChunkIndices) ? support.groundingChunkIndices : []));
    const urls = chunks.map((chunk) => object(chunk.web).uri);
    const resolveUrls = await resolveGoogleGroundingUrls(urls, fetcher);
    const usage = object(data.usageMetadata);
    result = { provider, model: string(data.modelVersion) || model, raw_response: records(object(candidate.content).parts).filter((part) => !part.thought).map((part) => string(part.text)).filter(Boolean).join("\n"),
      citations: [{ supports, chunks }], citation_urls: resolveUrls(urls.filter((_, index) => cited.has(index))), source_urls: resolveUrls(urls),
      input_tokens: number(usage.promptTokenCount), output_tokens: number(usage.candidatesTokenCount) + number(usage.thoughtsTokenCount),
      web_search_count: Array.isArray(grounding.webSearchQueries) ? grounding.webSearchQueries.length : chunks.length ? 1 : 0,
      request_parameters: { ...params, google_search: true } };
    if (candidate.finishReason && candidate.finishReason !== "STOP") throw new GeoProviderError("Gemini 웹 검색 답변이 완료되지 않았습니다.", true, result);
  }
  if (!result.raw_response.trim() || !result.web_search_count || (data.status && data.status !== "completed")) {
    throw new GeoProviderError(`${definition.label} 웹 검색 답변을 확인할 수 없습니다.`, true, result);
  }
  return result;
}
