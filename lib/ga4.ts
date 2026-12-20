import "server-only";

import type { BetaAnalyticsDataClient, protos } from "@google-analytics/data";
import { unstable_cache } from "next/cache";
import { ga4DateRanges, shiftDay, type Ga4Period } from "./ga4Periods";
import { classifyAiGa4Source, classifyGa4Source, type AiGa4Source, type Ga4Source } from "./ga4Sources";
import { createSupabaseAdminClient } from "./supabase/admin";
import { weekStart, type WeeklyTraffic } from "./geo-radar/metrics";

type Report = protos.google.analytics.data.v1beta.IRunReportResponse;
type ReportRequest = protos.google.analytics.data.v1beta.IRunReportRequest;
type Range = { startDate: string; endDate: string };
type Totals = { visitors: number; views: number; sessions: number; ai: number };
export type Ga4Day = { date: string; visitors: number; views: number };
export type Ga4Snapshot = {
  updatedAt: string;
  dateRange: Range;
  current: Totals;
  previous: Totals;
  sources: Record<Ga4Source, number>;
  aiSources: Record<AiGa4Source, number>;
  daily?: { current: Ga4Day[]; previous: Ga4Day[] };
  columnViews: { slug: string; views: number; aiSessions?: number }[];
};

export const GA4_CACHE_TAG = "ga4";
const pageRowLimit = 250_000;
let client: BetaAnalyticsDataClient | undefined;

export function isGa4Configured() {
  return Boolean(process.env.GA4_PROPERTY_ID?.trim() && process.env.GA4_SERVICE_ACCOUNT_JSON?.trim());
}

async function getGa4Client() {
  const encoded = process.env.GA4_SERVICE_ACCOUNT_JSON?.trim();
  if (!encoded) return null;
  if (client) return client;

  let credentials: { client_email?: unknown; private_key?: unknown };
  try {
    credentials = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  } catch {
    throw new Error("Invalid GA4 service account JSON");
  }
  if (!credentials || typeof credentials.client_email !== "string" || !credentials.client_email ||
      typeof credentials.private_key !== "string" || !credentials.private_key.startsWith("-----BEGIN PRIVATE KEY-----")) {
    throw new Error("Invalid GA4 service account credentials");
  }
  const { BetaAnalyticsDataClient } = await import("@google-analytics/data");
  client ??= new BetaAnalyticsDataClient({ credentials: {
    client_email: credentials.client_email,
    private_key: credentials.private_key,
  } });
  return client;
}

function totalsReport(dateRange: Range): ReportRequest {
  return {
    dateRanges: [dateRange],
    metrics: [{ name: "activeUsers" }, { name: "screenPageViews" }, { name: "sessions" }],
  };
}

function sourcesReport(dateRange: Range): ReportRequest {
  return {
    dateRanges: [dateRange], dimensions: [{ name: "sessionSource" }, { name: "sessionMedium" }],
    metrics: [{ name: "sessions" }], limit: pageRowLimit,
  };
}

const columnPathFilter = (fieldName: "pagePath" | "landingPage") => ({
  filter: { fieldName, stringFilter: { matchType: "FULL_REGEXP" as const, value: "^/column/[^/]+/?$" } },
});

function columnReport(dateRange: Range): ReportRequest {
  return {
    dateRanges: [dateRange], dimensions: [{ name: "pagePath" }], metrics: [{ name: "screenPageViews" }],
    dimensionFilter: {
      andGroup: { expressions: [
        columnPathFilter("pagePath"),
        { notExpression: { filter: { fieldName: "pagePath", inListFilter: {
          values: ["/column/all", "/column/all/", "/column/category", "/column/category/"],
        } } } },
      ] },
    },
    orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
    limit: pageRowLimit,
  };
}

function count(value: string | null | undefined) {
  const result = Number(value ?? 0);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error("Invalid GA4 metric");
  return result;
}

function readTotals(report: Report) {
  const values = report.rows?.[0]?.metricValues;
  return { visitors: count(values?.[0]?.value), views: count(values?.[1]?.value), sessions: count(values?.[2]?.value) };
}

function readSources(report: Report, sessions: number) {
  const buckets: Record<Ga4Source, number> = { naver: 0, google: 0, ai: 0, direct: 0, social: 0, other: 0 };
  const ai: Ga4Snapshot["aiSources"] = { chatgpt: 0, perplexity: 0, other: 0 };
  let classified = 0;
  for (const row of report.rows ?? []) {
    const source = row.dimensionValues?.[0]?.value ?? "";
    const key = classifyGa4Source(source, row.dimensionValues?.[1]?.value ?? "");
    const amount = count(row.metricValues?.[0]?.value);
    buckets[key] += amount;
    const aiSource = classifyAiGa4Source(source);
    if (aiSource) ai[aiSource] += amount;
    classified += amount;
  }
  // Keep unattributed or thresholded GA4 sessions in the remainder.
  buckets.other += sessions - classified;
  if (buckets.other < 0) throw new Error("GA4 session totals do not reconcile");
  return { buckets, ai };
}

function columnSlug(path: string) {
  const encoded = /^\/column\/([^/]+)\/?$/.exec(path)?.[1];
  if (!encoded) return;
  try {
    const slug = decodeURIComponent(encoded).normalize("NFC").toLowerCase();
    if (/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(slug) && slug !== "all" && slug !== "category") return slug;
  } catch {
    return;
  }
}

function columnCounts(report: Report, include: (source: string) => boolean) {
  if ((report.rowCount ?? 0) > (report.rows?.length ?? 0)) throw new Error("GA4 column report was truncated");
  const totals = new Map<string, number>();
  for (const row of report.rows ?? []) {
    const slug = columnSlug(row.dimensionValues?.[0]?.value ?? "");
    if (slug && include(row.dimensionValues?.[1]?.value ?? "")) totals.set(slug, (totals.get(slug) ?? 0) + count(row.metricValues?.[0]?.value));
  }
  return totals;
}

function readDaily(report: Report, range: Range): Ga4Day[] {
  const days = new Map((report.rows ?? []).map(({ dimensionValues, metricValues }) => [
    dimensionValues?.[0]?.value,
    { visitors: count(metricValues?.[0]?.value), views: count(metricValues?.[1]?.value) },
  ]));
  const series: Ga4Day[] = [];
  for (let date = range.startDate; date <= range.endDate; date = shiftDay(date, 1)) {
    series.push({ date, ...(days.get(date.replaceAll("-", "")) ?? { visitors: 0, views: 0 }) });
  }
  return series;
}

async function fetchSnapshot(propertyId: string, ranges: ReturnType<typeof ga4DateRanges>): Promise<Ga4Snapshot> {
  if (!/^\d+$/.test(propertyId)) throw new Error("GA4 property ID must be numeric");
  const sdk = await getGa4Client();
  if (!sdk) throw new Error("GA4 client is missing");
  const requestedAt = new Date().toISOString();
  const property = `properties/${propertyId}`;
  const [primary, extra] = await Promise.all([sdk.batchRunReports({
    property,
    requests: [totalsReport(ranges.current), totalsReport(ranges.previous), columnReport(ranges.current),
      sourcesReport(ranges.current), sourcesReport(ranges.previous)],
  }, { timeout: 12_000 }), sdk.batchRunReports({
    property,
    requests: [
      { dateRanges: [{ startDate: ranges.previous.startDate, endDate: ranges.current.endDate }],
        dimensions: [{ name: "date" }], metrics: [{ name: "activeUsers" }, { name: "screenPageViews" }] },
      { dateRanges: [ranges.current], dimensions: [{ name: "landingPage" }, { name: "sessionSource" }],
        metrics: [{ name: "sessions" }], dimensionFilter: columnPathFilter("landingPage"), limit: pageRowLimit },
    ],
  }, { timeout: 12_000 }).catch(error => {
    reportFailure(error);
    return undefined;
  })]);
  const [response] = primary;
  if (response.reports?.length !== 5) throw new Error("Incomplete GA4 batch response");
  const [currentReport, previousReport, columns, currentSources, previousSources] = response.reports;
  if (currentReport.metadata?.timeZone && currentReport.metadata.timeZone !== "Asia/Seoul") {
    throw new Error("GA4 property time zone must be Asia/Seoul");
  }
  const current = readTotals(currentReport);
  const previous = readTotals(previousReport);
  const { buckets: sources, ai: aiSources } = readSources(currentSources, current.sessions);
  const [trend, referrals] = extra?.[0].reports ?? [];
  const referralCounts = referrals ? columnCounts(referrals, source => Boolean(classifyAiGa4Source(source))) : undefined;
  const columnViews = [...columnCounts(columns, () => true)].map(([slug, views]) => ({
    slug, views, aiSessions: referralCounts?.get(slug),
  })).sort((a, b) => b.views - a.views || a.slug.localeCompare(b.slug));
  return {
    updatedAt: requestedAt, dateRange: ranges.current,
    current: { ...current, ai: sources.ai },
    previous: { ...previous, ai: readSources(previousSources, previous.sessions).buckets.ai },
    sources, aiSources, columnViews,
    daily: trend ? { current: readDaily(trend, ranges.current), previous: readDaily(trend, ranges.previous) } : undefined,
  };
}

function reportFailure(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  // Log only classification. SDK errors can include request configuration or authentication data.
  if (typeof code === "number") console.error("GA4 batch request failed", { code });
  else if (error instanceof Error && [
    "Invalid GA4 service account JSON", "Invalid GA4 service account credentials",
    "GA4 property ID must be numeric", "GA4 property time zone must be Asia/Seoul",
    "Incomplete GA4 batch response", "GA4 session totals do not reconcile", "GA4 column report was truncated", "Invalid GA4 metric",
  ].includes(error.message)) console.error("GA4 dashboard:", error.message);
  else console.error("GA4 dashboard: analytics request or authentication failed");
}

async function storeSnapshot(key: string, snapshot: Ga4Snapshot) {
  try {
    const database = createSupabaseAdminClient();
    // Ignore an older request that completed after a newer one.
    const { error } = await database.from("site_settings").insert({
      key, value: snapshot, updated_at: snapshot.updatedAt,
    });
    if (!error) return;
    if (error.code !== "23505") throw error;
    const { error: updateError } = await database.from("site_settings").update({
      value: snapshot, updated_at: snapshot.updatedAt,
    }).eq("key", key).lt("updated_at", snapshot.updatedAt);
    if (updateError) throw updateError;
  } catch {
    console.error("GA4 last successful snapshot could not be stored");
  }
}

async function readSnapshot(key: string) {
  try {
    const { data, error } = await createSupabaseAdminClient().from("site_settings").select("value")
      .eq("key", key).maybeSingle<{ value: Ga4Snapshot }>();
    if (error) throw error;
    return data?.value ?? null;
  } catch {
    console.error("GA4 last successful snapshot could not be loaded");
    return null;
  }
}

type ReportResult = { status: "ok" | "error" | "unconfigured"; data: Ga4Snapshot | null };

const readReport = unstable_cache(async (propertyId: string, period: Ga4Period, ranges: ReturnType<typeof ga4DateRanges>): Promise<ReportResult> => {
  const key = `ga4:snapshot:v2:${propertyId}:${period}`;
  try {
    const data = await fetchSnapshot(propertyId, ranges);
    await storeSnapshot(key, data);
    return { status: "ok", data };
  } catch (error) {
    reportFailure(error);
    return { status: "error", data: await readSnapshot(key) };
  }
}, [GA4_CACHE_TAG, "v2"], { tags: [GA4_CACHE_TAG], revalidate: 600 });

export async function getGa4Report(period: Ga4Period): Promise<ReportResult> {
  if (!isGa4Configured()) return { status: "unconfigured", data: null };
  return readReport(process.env.GA4_PROPERTY_ID!.trim(), period, ga4DateRanges(period));
}

type WeeklyTrafficResult = { status: "ok" | "error" | "unconfigured"; weeks: WeeklyTraffic[] };
const readGeoTraffic = unstable_cache(async (propertyId: string, startDate: string, endDate: string): Promise<WeeklyTrafficResult> => {
  try {
    if (!/^\d+$/.test(propertyId)) throw new Error("GA4 property ID must be numeric");
    const sdk = await getGa4Client();
    if (!sdk) throw new Error("GA4 client is missing");
    const [report] = await sdk.runReport({ property: `properties/${propertyId}`, dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "date" }, { name: "sessionSource" }], metrics: [{ name: "sessions" }], limit: pageRowLimit }, { timeout: 12_000 });
    if (report.metadata?.timeZone && report.metadata.timeZone !== "Asia/Seoul") throw new Error("GA4 property time zone must be Asia/Seoul");
    if ((report.rowCount ?? 0) > (report.rows?.length ?? 0)) throw new Error("GA4 column report was truncated");
    const buckets = new Map<string, WeeklyTraffic>();
    for (let week = weekStart(startDate); week <= endDate; week = shiftDay(week, 7)) buckets.set(week, { week, chatgpt: 0, perplexity: 0 });
    for (const row of report.rows ?? []) {
      const day = row.dimensionValues?.[0]?.value ?? "";
      const source = classifyAiGa4Source(row.dimensionValues?.[1]?.value ?? "");
      if (!/^\d{8}$/.test(day) || (source !== "chatgpt" && source !== "perplexity")) continue;
      const week = weekStart(`${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`);
      const bucket = buckets.get(week);
      if (bucket) bucket[source] += count(row.metricValues?.[0]?.value);
    }
    return { status: "ok", weeks: [...buckets.values()] };
  } catch (error) {
    reportFailure(error);
    return { status: "error", weeks: [] };
  }
}, [GA4_CACHE_TAG, "geo-weekly-v1"], { tags: [GA4_CACHE_TAG], revalidate: 600 });

export async function getGeoWeeklyTraffic(startDate: string, endDate: string): Promise<WeeklyTrafficResult> {
  if (!isGa4Configured()) return { status: "unconfigured", weeks: [] };
  return readGeoTraffic(process.env.GA4_PROPERTY_ID!.trim(), startDate, endDate);
}
