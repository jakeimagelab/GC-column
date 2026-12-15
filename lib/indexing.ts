import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";
import { after } from "next/server";
import { SITE_URL } from "@/content/site";
import { isProductionSiteHost } from "./site-url.mjs";
import { getSiteSettings } from "./siteSettings";
import { matchesBlockedPath } from "./siteSettingsModel";
import { createSupabaseAdminClient } from "./supabase/admin";

export const indexingPaths = ["/column", "/sitemap.xml"];

type RequestEntry = { id: number; url: string };
type ClaimResult = { entries?: RequestEntry[]; limited?: boolean };

export async function requestIndexNow(paths: string[], manual = false) {
  const settings = await getSiteSettings();
  if (settings.site.searchAllowed === false) return { ok: false, message: "검색 노출을 켜면 색인 요청을 보낼 수 있습니다." };
  const allowedPaths = paths.filter(path => !matchesBlockedPath(path, settings.geo.blockedPaths));
  if (!allowedPaths.length) return { ok: false, message: "색인 요청을 보낼 주소가 없습니다." };
  const client = createSupabaseAdminClient();
  const site = new URL(SITE_URL);
  const key = process.env.INDEXNOW_KEY?.trim() ?? "";
  const skipReason = !isProductionSiteHost(site.hostname) ? "운영 도메인이 아닌 주소에서는 전송을 건너뜀"
    : !key ? "INDEXNOW_KEY 미설정으로 건너뜀"
    : !/^[a-zA-Z0-9-]{8,128}$/.test(key) ? "INDEXNOW_KEY 형식 오류로 건너뜀" : null;
  const { data, error } = await client.rpc("claim_indexnow", {
    urls: allowedPaths.map((path) => new URL(path, site).href),
    manual_request: manual,
    skip_reason: skipReason,
  });
  if (error || !data) throw new Error("색인 요청을 기록하지 못했습니다.", { cause: error });
  const claim = data as ClaimResult;
  if (claim.limited) return { ok: false, message: "오늘 수동 요청 한도 3회를 사용했습니다. 한국 시간 자정에 초기화됩니다." };
  if (skipReason) return { ok: false, message: skipReason };

  const entries = claim.entries ?? [];
  if (!entries.length) return { ok: false, message: "최근 10분 안에 요청한 주소입니다." };
  let failed = false;

  for (let offset = 0; offset < entries.length; offset += 10000) {
    const batch = entries.slice(offset, offset + 10000);
    let status = "failed";
    let responseText: string;
    try {
      const response = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host: site.host,
          key,
          keyLocation: new URL(`/${key}.txt`, site).href,
          urlList: batch.map((entry) => entry.url),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const details = (await response.text()).replaceAll(key, "[key]").trim().slice(0, 500);
      responseText = `HTTP ${response.status}${details ? ` · ${details}` : ""}`;
      if (response.ok) status = "success";
    } catch {
      responseText = "IndexNow 응답을 받지 못했습니다.";
    }

    failed ||= status === "failed";
    for (let i = 0; i < batch.length; i += 200) {
      const { error: logError } = await client.from("indexing_log").update({ status, response: responseText })
        .in("id", batch.slice(i, i + 200).map((entry) => entry.id));
      if (logError) throw new Error("색인 응답을 기록하지 못했습니다.", { cause: logError });
    }
  }
  return { ok: !failed, message: failed ? "일부 색인 요청이 실패했습니다. 색인 상태를 확인해 주세요." : `${entries.length}개 주소의 색인 요청이 접수됐습니다.` };
}

export function revalidatePublicColumn(slug: string, options: { index?: boolean; previousSlug?: string } = {}) {
  const article = `/column/${encodeURIComponent(slug)}`;
  const previous = options.previousSlug ? `/column/${encodeURIComponent(options.previousSlug)}` : undefined;
  revalidateTag("columns", { expire: 0 });
  for (const path of ["/", "/column", "/column/all", article, "/sitemap.xml", "/rss.xml", "/llms.txt", "/llms-full.txt"]) {
    revalidatePath(path);
  }
  revalidatePath(`${article}/opengraph-image`);
  if (previous) revalidatePath(previous);

  if (!options.index) return;
  after(async () => {
    const result = await Promise.allSettled([
      requestIndexNow([article, ...indexingPaths, ...(previous ? [previous] : [])]),
      createSupabaseAdminClient().from("indexing_log").insert([
        { kind: "sitemap", url: new URL("/sitemap.xml", SITE_URL).href, status: "success", response: "캐시 갱신 요청 완료" },
        { kind: "llms", url: new URL("/llms.txt", SITE_URL).href, status: "success", response: "llms.txt · llms-full.txt 캐시 갱신 요청 완료" },
      ]).then(({ error }) => { if (error) throw error; }),
    ]);
    for (const item of result) if (item.status === "rejected") console.error("Publication indexing task failed", item.reason);
  });
}
