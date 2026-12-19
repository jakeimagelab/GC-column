export const siteSettingKeys = ["site", "search", "geo"] as const;
export type SiteSettingKey = (typeof siteSettingKeys)[number];

export const faviconSizes = [32, 180, 192, 512] as const;
export type FaviconSet = Partial<Record<(typeof faviconSizes)[number], string>>;

export const socialLinks = [
  ["naverPlace", "네이버 플레이스", "https://naver.me/…"],
  ["kakaoMap", "카카오맵", "주소를 붙여넣으세요"],
  ["instagram", "인스타그램", "주소를 붙여넣으세요"],
  ["youtube", "유튜브", "주소를 붙여넣으세요"],
  ["blog", "블로그", "주소를 붙여넣으세요"],
  ["naverBooking", "네이버 예약", "주소를 붙여넣으세요"],
] as const;

export const verificationProviders = [
  ["naver", "N", "네이버 서치어드바이저", "#03C75A"],
  ["google", "G", "구글 서치콘솔", "#4285F4"],
  ["bing", "b", "빙 웹마스터", "#008373"],
  ["daum", "D", "다음 웹마스터", "#4385F7"],
] as const;

export const analyticsProviders = [
  ["ga4", "GA", "구글 애널리틱스 (GA4)", "#E37400"],
  ["naverAnalytics", "N", "네이버 애널리틱스", "#03C75A"],
  ["metaPixel", "M", "메타(페이스북) 픽셀", "#0866FF"],
] as const;

export const aiCrawlers = [
  { key: "chatgpt", label: "ChatGPT (OpenAI)", agents: ["GPTBot", "OAI-SearchBot", "ChatGPT-User"] },
  { key: "perplexity", label: "Perplexity", agents: ["PerplexityBot", "Perplexity-User"] },
  { key: "claude", label: "Claude (Anthropic)", agents: ["ClaudeBot", "Claude-SearchBot", "Claude-User"] },
  { key: "googleAi", label: "구글 AI (Gemini·AI 개요)", agents: ["Google-Extended"] },
  { key: "naver", label: "네이버", agents: ["Yeti"] },
] as const;

export type Connection = { code: string; enabled: boolean };
export type SearchProvider = typeof verificationProviders[number][0] | typeof analyticsProviders[number][0];
export type SearchSettings = Partial<Record<SearchProvider, Connection>>;
export type SiteBasics = {
  name?: string;
  description?: string;
  searchAllowed?: boolean;
  shareImage?: string;
  favicon?: string;
  favicons?: FaviconSet;
  links?: Partial<Record<typeof socialLinks[number][0], string>>;
};

export type GeoSettings = {
  bots?: Partial<Record<typeof aiCrawlers[number]["key"], boolean>>;
  clinicName?: string;
  clinicAddress?: string;
  clinicPhone?: string;
  doctorName?: string;
  doctorRole?: string;
  experienceYears?: string;
  trustChips?: string;
  areaServed?: string;
  aiImageDailyLimit?: string;
  education?: string;
  career?: string;
  credentials?: string;
  profiles?: string;
  introduction?: string;
  blockedPaths?: string[];
  hours?: Record<string, string>;
};

export type SiteSettings = { site: SiteBasics; search: SearchSettings; geo: GeoSettings };

export function approvedSetting(value?: string) {
  return value?.split("\n").map(line => line.trim())
    .filter(line => line && !/\[[^\]\n]+\]/.test(line)).join("\n") || undefined;
}

export function matchesBlockedPath(path: string, patterns: string[] = []) {
  return patterns.some(pattern => {
    const regex = pattern.split(/([*$])/).map((part, index, all) =>
      part === "*" ? ".*" : part === "$" && index === all.length - 2 ? "$" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    ).join("");
    return new RegExp(`^${regex}`).test(path);
  });
}
