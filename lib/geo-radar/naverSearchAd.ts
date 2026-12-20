import "server-only";
import { createHmac } from "node:crypto";
import { keywordVolume } from "./keywordQuestions";
import { searchAdSeeds } from "./treatmentAliases";
import type { KeywordInput } from "./types";

const endpoint = "https://api.searchad.naver.com";
const path = "/keywordstool";

function credentials() {
  const customer = process.env.NAVER_SEARCHAD_CUSTOMER_ID?.trim();
  const license = process.env.NAVER_SEARCHAD_ACCESS_LICENSE?.trim();
  const secret = process.env.NAVER_SEARCHAD_SECRET_KEY?.trim();
  return customer && license && secret ? { customer, license, secret } : null;
}

export function hasNaverSearchAdKeys() {
  return credentials() !== null;
}

export function searchAdSignature(timestamp: string, secret: string) {
  return createHmac("sha256", secret).update(`${timestamp}.GET.${path}`).digest("base64");
}

type NaverKeyword = {
  relKeyword: unknown;
  monthlyPcQcCnt: unknown;
  monthlyMobileQcCnt: unknown;
  compIdx: unknown;
};

export async function collectNaverKeywords(seeds = searchAdSeeds): Promise<KeywordInput[]> {
  const config = credentials();
  if (!config) throw new Error("네이버 키 없음 · 키워드 엑셀을 올려 주세요.");
  const hints = [...new Set(seeds.map((seed) => seed.replace(/\s+/gu, "")).filter(Boolean))];
  const rows: KeywordInput[] = [];

  for (let offset = 0; offset < hints.length; offset += 5) {
    const hintKeywords = hints.slice(offset, offset + 5).join(",");
    const timestamp = Date.now().toString();
    const url = new URL(path, endpoint);
    url.search = new URLSearchParams({ hintKeywords, showDetail: "1" }).toString();
    const response = await fetch(url, {
      method: "GET", cache: "no-store", signal: AbortSignal.timeout(12000),
      headers: {
        "X-Timestamp": timestamp,
        "X-API-KEY": config.license,
        "X-Customer": config.customer,
        "X-Signature": searchAdSignature(timestamp, config.secret),
      },
    }).catch(() => { throw new Error("네이버 검색광고에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요."); });
    if (!response.ok) throw new Error(`네이버 검색광고 조회 실패 (HTTP ${response.status}). API 연결 상태를 확인해 주세요.`);
    const payload = await response.json().catch(() => null) as { keywordList?: NaverKeyword[] } | null;
    if (!Array.isArray(payload?.keywordList)) throw new Error("네이버 키워드 응답 형식을 확인해 주세요.");
    for (const row of payload.keywordList) {
      rows.push({ ...keywordVolume(row.relKeyword, row.monthlyPcQcCnt, row.monthlyMobileQcCnt, row.compIdx), seed: hintKeywords, source: "naver_api" });
    }
  }
  if (!rows.length) throw new Error("네이버에서 수집된 키워드가 없습니다.");
  return rows;
}
