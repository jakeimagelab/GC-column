export const ga4Sources = [
  { key: "naver", label: "네이버" },
  { key: "google", label: "구글" },
  { key: "ai", label: "AI 검색" },
  { key: "direct", label: "직접 방문" },
  { key: "social", label: "SNS·카카오" },
  { key: "other", label: "기타" },
] as const;

export type Ga4Source = (typeof ga4Sources)[number]["key"];

export const aiGa4Sources = [
  ["chatgpt", "ChatGPT", /(?:^|[./_\s-])(?:chatgpt(?:\.com)?|chat\.openai\.com)(?:$|[./_\s-])/],
  ["perplexity", "Perplexity", /(?:^|[./_\s-])perplexity(?:$|[./_\s-])/],
  ["other", "Gemini·기타", /(?:^|[./_\s-])(?:gemini(?:\.google\.com)?|copilot|claude(?:\.ai)?)(?:$|[./_\s-])/],
] as const;
export type AiGa4Source = typeof aiGa4Sources[number][0];

export function classifyAiGa4Source(sessionSource: string) {
  const source = sessionSource.trim().toLowerCase().replace(/^https?:\/\//, "");
  return aiGa4Sources.find(([, , pattern]) => pattern.test(source))?.[0];
}
const naverSource = /(?:^|[./_\s-])naver(?:$|[./_\s-])/;
const googleSource = /(?:^|[./_\s-])google(?:$|[./_\s-])/;
const socialSource = /(?:^|[./_\s-])(?:instagram|facebook|kakao|youtube|threads|youtu\.be|t\.co|x\.com)(?:$|[./_\s-])/;

export function classifyGa4Source(sessionSource = "", sessionMedium = ""): Ga4Source {
  const source = sessionSource.trim().toLowerCase().replace(/^https?:\/\//, "");
  const medium = sessionMedium.trim().toLowerCase();
  if (classifyAiGa4Source(source)) return "ai";
  if (naverSource.test(source)) return "naver";
  if (googleSource.test(source)) return "google";
  if (socialSource.test(source)) return "social";
  if (source === "(direct)" || source === "(none)" || medium === "(none)") return "direct";
  return "other";
}
