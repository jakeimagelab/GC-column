import "server-only";
import type { GeoRegion } from "./measureTypes";

export type ClinicCandidate = {
  canonical_name: string; normalized_name: string; address: string; address_key: string; phone: string | null; phone_key: string;
  latitude: number | null; longitude: number | null; district: string | null; website: string | null;
  source: "hira" | "kakao"; source_id: string;
};
type JsonObject = Record<string, unknown>;

export function normalizeClinicName(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").replace(/피부과의원$/, "피부과");
}
export function normalizeAddress(value: string) {
  return value.normalize("NFKC").replace(/^서울특별시/, "서울").replace(/^서울시/, "서울").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
}
export const normalizePhone = (value: string | null) => (value ?? "").replace(/\D/g, "");
export function isGloryName(name: string) { return /글로리(?:피부과)?(?:의원|클리닉|피부과)|glory(?:dermatology|clinic)/iu.test(normalizeClinicName(name)); }
export function isOtherGloryBranch(name: string, context = "") {
  return isGloryName(name) && (/(?:명동|제주)(?:점|지점)?/u.test(name) || /글로리(?:피부과)?의원\s*(?:\(?\s*)[가-힣]{2,8}(?:지점|점)(?![가-힣])/u.test(name) && !/언주|논현|강남/u.test(name)
    || /(?:명동점|제주점|제주(?:특별자치도|시|도)|서울(?:특별시)?\s*중구\s*명동)/u.test(context));
}
export function hasGloryAddress(context: string) { return /봉은사로\s*207(?!\d)|언주역/u.test(context); }

export function clinicSourceStatuses(env: NodeJS.ProcessEnv = process.env) {
  return { hira: Boolean(env.DATA_GO_KR_SERVICE_KEY?.trim()), kakao: Boolean(env.KAKAO_REST_API_KEY?.trim()) };
}

function text(value: unknown) { return String(value ?? "").trim(); }
function coordinate(value: unknown, min: number, max: number) {
  if (!text(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}
function districtFromAddress(address: string) { return address.match(/(?:서울(?:특별시|시)?\s+)([가-힣]+구)(?=\s|$)/u)?.[1] ?? null; }
function safeWebsite(value: unknown) {
  const url = text(value);
  try { const parsed = new URL(url); return ["https:", "http:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.href : null; }
  catch { return null; }
}

function clinic(source: ClinicCandidate["source"], id: unknown, name: unknown, address: unknown, phone: unknown,
  latitude: unknown, longitude: unknown, website: unknown): ClinicCandidate | null {
  const canonical_name = text(name), road = text(address), phoneValue = text(phone) || null;
  if (!canonical_name || !road) return null;
  const normalized_name = normalizeClinicName(canonical_name), address_key = normalizeAddress(road), phone_key = normalizePhone(phoneValue);
  return { canonical_name, normalized_name, address: road, address_key, phone: phoneValue, phone_key,
    latitude: coordinate(latitude, -90, 90), longitude: coordinate(longitude, -180, 180), district: districtFromAddress(road),
    website: safeWebsite(website), source, source_id: text(id) || `${normalized_name}|${address_key}|${phone_key}` };
}

export function distanceMeters(lat: number, lng: number, centerLat: number, centerLng: number) {
  const radians = Math.PI / 180;
  const a = Math.sin((lat - centerLat) * radians / 2) ** 2 + Math.cos(lat * radians) * Math.cos(centerLat * radians) * Math.sin((lng - centerLng) * radians / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(a)));
}

function inRegion(item: ClinicCandidate, region: GeoRegion) {
  if (!item.district) return false;
  if (region.radius) return item.latitude === null || item.longitude === null || distanceMeters(item.latitude, item.longitude, region.latitude, region.longitude) <= region.radius;
  return (region.districts as readonly string[]).includes(item.district);
}

// Keep HIRA identity fields and fill missing contact/coordinate information from Kakao.
export function mergeClinicCandidates(primary: ClinicCandidate[], supplements: ClinicCandidate[]) {
  const rows: ClinicCandidate[] = [];
  for (const item of [...primary, ...supplements]) {
    const existing = rows.find((row) => (row.source === item.source && row.source_id === item.source_id) ||
      (row.normalized_name === item.normalized_name && (row.address_key === item.address_key || Boolean(row.phone_key && row.phone_key === item.phone_key))));
    if (!existing) { rows.push({ ...item }); continue; }
    existing.phone ||= item.phone;
    existing.phone_key ||= item.phone_key;
    existing.latitude ??= item.latitude;
    existing.longitude ??= item.longitude;
    existing.website ||= item.website;
  }
  return rows;
}

function xmlValue(value: string) {
  return value.replace(/&#(\d+);|&#x([0-9a-f]+);|&(amp|lt|gt|quot|apos);/gi, (match, decimal: string | undefined, hex: string | undefined, entity: string | undefined) => {
    if (decimal || hex) { const code = decimal ? Number(decimal) : parseInt(hex!, 16); return code <= 0x10ffff ? String.fromCodePoint(code) : ""; }
    return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[entity ?? ""] ?? match;
  });
}
function parseHiraPage(raw: string) {
  if (raw.trimStart().startsWith("<")) {
    // The public hospital service also returns XML, including errors for invalid keys.
    const code = raw.match(/<resultCode>([^<]*)<\/resultCode>/)?.[1];
    if (code !== "00" && code !== "0") throw new Error("심평원 API 인증 또는 조회 실패");
    const rows = Array.from(raw.matchAll(/<item>([\s\S]*?)<\/item>/g), (item) => Object.fromEntries(Array.from(item[1].matchAll(/<([A-Za-z0-9_]+)>([\s\S]*?)<\/\1>/g), (field) => [field[1], xmlValue(field[2].replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1"))])));
    return { rows, total: Number(raw.match(/<totalCount>(\d+)<\/totalCount>/)?.[1] ?? rows.length) };
  }
  const data = JSON.parse(raw) as { response?: { header?: { resultCode?: string | number }; body?: { totalCount?: number; items?: { item?: JsonObject[] | JsonObject } | "" } } };
  if (!["00", "0"].includes(String(data.response?.header?.resultCode))) throw new Error("심평원 API 인증 또는 조회 실패");
  const body = data.response?.body;
  const items = body?.items && body.items.item;
  const rows = Array.isArray(items) ? items : items ? [items] : [];
  return { rows, total: Number(body?.totalCount ?? rows.length) };
}

export async function fetchHiraClinics(region: GeoRegion, fetcher: typeof fetch = fetch, env: NodeJS.ProcessEnv = process.env): Promise<ClinicCandidate[]> {
  let key = env.DATA_GO_KR_SERVICE_KEY?.trim();
  if (!key) throw new Error("심평원 키 없음");
  try { key = decodeURIComponent(key); } catch { /* Raw service key. */ }
  const result: ClinicCandidate[] = [];
  const size = 1000;
  const deadline = Date.now() + 180_000;
  for (let page = 1; ; page++) {
    if (Date.now() > deadline) throw new Error("심평원 목록 조회 시간 초과");
    const url = new URL("https://apis.data.go.kr/B551182/hospInfoServicev2/getHospBasisList");
    const query = { serviceKey: key, sidoCd: "110000", dgsbjtCd: "14", numOfRows: String(size), pageNo: String(page), _type: "json" };
    Object.entries(query).forEach(([name, value]) => url.searchParams.set(name, value));
    if (region.radius) { url.searchParams.set("xPos", String(region.longitude)); url.searchParams.set("yPos", String(region.latitude)); url.searchParams.set("radius", String(region.radius)); }
    let response: Response;
    try { response = await fetcher(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) }); }
    catch { throw new Error("심평원 연결 또는 응답 시간 초과"); }
    if (!response.ok) throw new Error(`심평원 목록 조회 실패 (HTTP ${response.status})`);
    const { rows, total } = parseHiraPage(await response.text());
    for (const row of rows) {
      const item = clinic("hira", row.ykiho, row.yadmNm, row.addr, row.telno, row.YPos, row.XPos, row.hospUrl);
      if (item && inRegion(item, region)) result.push(item);
    }
    if (!rows.length || page * size >= total || rows.length < size) break;
  }
  return mergeClinicCandidates(result, []);
}

export async function fetchKakaoClinics(region: GeoRegion, district?: string, fetcher: typeof fetch = fetch, env: NodeJS.ProcessEnv = process.env): Promise<ClinicCandidate[]> {
  const key = env.KAKAO_REST_API_KEY?.trim();
  if (!key) throw new Error("카카오 로컬 키 없음");
  const result: ClinicCandidate[] = [];
  for (const keyword of ["피부과", "피부 시술 의원"]) {
    for (let page = 1; page <= 3; page++) {
      const url = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
      const params = { query: district ? `서울 ${district} ${keyword}` : keyword, category_group_code: "HP8", page: String(page), size: "15" };
      Object.entries(params).forEach(([name, value]) => url.searchParams.set(name, value));
      if (region.radius) {
        url.searchParams.set("x", String(region.longitude)); url.searchParams.set("y", String(region.latitude));
        url.searchParams.set("radius", String(region.radius)); url.searchParams.set("sort", "distance");
      }
      let response: Response;
      try { response = await fetcher(url, { headers: { Authorization: `KakaoAK ${key}` }, cache: "no-store", signal: AbortSignal.timeout(18_000) }); }
      catch { throw new Error("카카오 로컬 연결 또는 응답 시간 초과"); }
      if (!response.ok) throw new Error(`카카오 로컬 조회 실패 (HTTP ${response.status})`);
      const data = await response.json() as { documents?: JsonObject[]; meta?: { is_end?: boolean } };
      for (const row of data.documents ?? []) {
        const specialty = `${text(row.category_name)} ${text(row.place_name)}`;
        if (!/피부|성형외과/.test(specialty) && /치과|한의원|정형외과|산부인과|소아청소년과|이비인후과|안과|동물병원/.test(specialty)) continue;
        const item = clinic("kakao", row.id, row.place_name, row.road_address_name || row.address_name, row.phone, row.y, row.x, row.place_url);
        if (item && inRegion(item, region) && (!district || item.district === district)) result.push(item);
      }
      if (data.meta?.is_end || !data.documents?.length) break;
    }
  }
  return mergeClinicCandidates([], result);
}
