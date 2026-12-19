import type { GeoClinic, GeoColumnLink, GeoMention, GeoPrompt, GeoResponse } from "./measureTypes";

const kstDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });
export const seoulDay = (value: string | Date) => kstDate.format(new Date(value));
export function shiftGeoDay(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function weekStart(day: string) {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return shiftGeoDay(day, -(weekday + 6) % 7);
}
export const measuredResponses = (responses: GeoResponse[]) => responses.filter((response) => response.scored_at !== null);
export const rate = (count: number, total: number) => total ? count / total : null;
export const percent = (value: number | null) => value === null ? "—" : `${Math.round(value * 1000) / 10}%`;

export function gloryRates(responses: GeoResponse[]) {
  const measured = measuredResponses(responses);
  const verified = measured.filter((item) => item.glory_mentioned !== null);
  const visible = verified.filter((item) => item.glory_mentioned).length;
  const cited = measured.filter((item) => item.glory_cited).length;
  return { visible, misses: verified.length - visible, verified: verified.length, pending: measured.length - verified.length, total: measured.length,
    mentionRate: rate(visible, verified.length), citationRate: rate(cited, measured.length) };
}

export function clinicRankings(responses: GeoResponse[], mentions: GeoMention[], clinics: GeoClinic[]) {
  const measured = measuredResponses(responses);
  const byResponse = new Map(measured.map((response) => [response.id, response]));
  const byClinic = new Map<string, Map<string, number>>();
  for (const mention of mentions) {
    if (!mention.clinic_id || mention.status !== "matched" || !byResponse.has(mention.response_id)) continue;
    const matches = byClinic.get(mention.clinic_id) ?? new Map<string, number>();
    matches.set(mention.response_id, Math.min(matches.get(mention.response_id) ?? Infinity, mention.rank));
    byClinic.set(mention.clinic_id, matches);
  }
  const rows = clinics.filter((clinic) => !clinic.excluded && (clinic.is_glory || byClinic.has(clinic.id))).map((clinic) => {
    const matches = byClinic.get(clinic.id) ?? new Map<string, number>();
    const denominator = clinic.is_glory ? measured.filter((item) => item.glory_mentioned !== null).length : measured.length;
    const count = matches.size;
    const topThree = [...matches.values()].filter((rank) => rank <= 3).length;
    const aiAgreement = new Set([...matches.keys()].map((id) => byResponse.get(id)!.provider)).size;
    return { clinic, count, topThree, mentionRate: rate(count, denominator), topThreeRate: rate(topThree, denominator), aiAgreement };
  });
  return rows.sort((a, b) => (b.mentionRate ?? -1) - (a.mentionRate ?? -1) || (b.topThreeRate ?? -1) - (a.topThreeRate ?? -1) || a.clinic.canonical_name.localeCompare(b.clinic.canonical_name, "ko"))
    .map((item, index) => ({ ...item, rank: item.count ? index + 1 : null }));
}

export type QuestionGap = ReturnType<typeof gloryRates> & { prompt: GeoPrompt };
export function questionGaps(prompts: GeoPrompt[], responses: GeoResponse[]): QuestionGap[] {
  const byPrompt = new Map<string, GeoResponse[]>();
  for (const response of responses) {
    const items = byPrompt.get(response.prompt_id) ?? [];
    items.push(response);
    byPrompt.set(response.prompt_id, items);
  }
  return prompts.filter((prompt) => prompt.status === "active").map((prompt) => ({ prompt, ...gloryRates(byPrompt.get(prompt.id) ?? []) }))
    .filter((gap) => gap.misses > 0).sort((a, b) => b.misses - a.misses || b.prompt.search_volume - a.prompt.search_volume || a.prompt.question.localeCompare(b.prompt.question, "ko"));
}

export type WeeklyTraffic = { week: string; chatgpt: number; perplexity: number };
export function weeklySeries(responses: GeoResponse[], firstDay: string, lastDay: string, traffic: WeeklyTraffic[] = []) {
  const buckets = new Map<string, GeoResponse[]>();
  for (const response of measuredResponses(responses)) {
    const week = weekStart(seoulDay(response.created_at));
    const list = buckets.get(week) ?? [];
    list.push(response);
    buckets.set(week, list);
  }
  const trafficByWeek = new Map(traffic.map((item) => [item.week, item]));
  const series = [];
  for (let week = weekStart(firstDay); week <= lastDay; week = shiftGeoDay(week, 7)) {
    const stats = gloryRates(buckets.get(week) ?? []);
    series.push({ week, ...stats, traffic: trafficByWeek.get(week) ?? null });
  }
  return series;
}

export function publishedQuestionChanges(links: GeoColumnLink[], prompts: GeoPrompt[], responses: GeoResponse[]) {
  const byPrompt = new Map(prompts.map((prompt) => [prompt.id, prompt]));
  return links.flatMap((link) => {
    const prompt = byPrompt.get(link.prompt_id);
    if (!prompt) return [];
    const measured = measuredResponses(responses).filter((response) => response.prompt_id === prompt.id);
    const before = measured.filter((response) => seoulDay(response.created_at) < link.published_at);
    const after = measured.filter((response) => seoulDay(response.created_at) >= link.published_at);
    const previousWeek = before.sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const latestWeek = after.sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const prior = gloryRates(previousWeek ? before.filter((item) => weekStart(seoulDay(item.created_at)) === weekStart(seoulDay(previousWeek.created_at))) : []);
    const current = gloryRates(latestWeek ? after.filter((item) => weekStart(seoulDay(item.created_at)) === weekStart(seoulDay(latestWeek.created_at))) : []);
    return [{ link, prompt, prior, current, improved: prior.verified > 0 && prior.visible === 0 && current.visible > 0 }];
  });
}

export function monthlyReport(month: string, prompts: GeoPrompt[], responses: GeoResponse[]) {
  const previousMonth = shiftGeoDay(`${month}-01`, -1).slice(0, 7);
  const current = responses.filter((item) => seoulDay(item.created_at).startsWith(month));
  const previous = responses.filter((item) => seoulDay(item.created_at).startsWith(previousMonth));
  const currentRates = gloryRates(current), previousRates = gloryRates(previous);
  const newExposure = prompts.filter((prompt) => {
    const old = gloryRates(previous.filter((item) => item.prompt_id === prompt.id));
    const latest = gloryRates(current.filter((item) => item.prompt_id === prompt.id));
    return old.verified > 0 && old.visible === 0 && latest.visible > 0;
  });
  return { current: currentRates, previous: previousRates, newExposure, nextColumns: questionGaps(prompts, current).slice(0, 3) };
}
