import { allowedQuestion, classifyKeyword, classifyKeywordInput } from "./keywordClassify";
import { treatmentQuestionName } from "./treatmentAliases";
import type { ClassifiedKeyword, KeywordInput, KeywordModifier, KeywordVolume, RootQuestionInput } from "./types";

export function parseSearchCount(value: unknown) {
  const text = String(value ?? "").trim().replace(/,/g, "");
  if (/^<\s*10$/.test(text)) return { value: 5, low: true };
  if (!/^\d+$/.test(text)) throw new Error("월간 검색수 형식을 확인해 주세요.");
  const count = Number(text);
  if (!Number.isSafeInteger(count) || count > 2147483647) throw new Error("월간 검색수 범위를 확인해 주세요.");
  return { value: count, low: false };
}

export function keywordVolume(keyword: unknown, pc: unknown, mobile: unknown, competition: unknown): KeywordVolume {
  if (typeof keyword !== "string" || !keyword.trim() || keyword.trim().length > 200 || keyword.includes("\0")) {
    throw new Error("연관키워드 형식을 확인해 주세요.");
  }
  const pcCount = parseSearchCount(pc);
  const mobileCount = parseSearchCount(mobile);
  return {
    keyword: keyword.trim(), pc_volume: pcCount.value, mobile_volume: mobileCount.value,
    competition: typeof competition === "string" ? competition.trim().slice(0, 40) || null : null,
    is_low_volume: pcCount.low || mobileCount.low,
  };
}

// The server validates Excel data again before storing it; client classification
// or total-volume values are never accepted as authoritative.
export function validateKeywordVolume(row: unknown): KeywordVolume {
  if (!row || typeof row !== "object") throw new Error("키워드 행 형식을 확인해 주세요.");
  const input = row as Partial<KeywordVolume>;
  if (typeof input.pc_volume !== "number" || typeof input.mobile_volume !== "number" ||
      typeof input.is_low_volume !== "boolean") throw new Error("월간 검색수 형식을 확인해 주세요.");
  return { ...keywordVolume(input.keyword, input.pc_volume, input.mobile_volume, input.competition), is_low_volume: input.is_low_volume };
}

export function mergeKeywords(previous: KeywordInput[], collected: KeywordInput[]): ClassifiedKeyword[] {
  const latest = new Map<string, ClassifiedKeyword>();
  for (const row of [...previous, ...collected]) {
    const classified = classifyKeywordInput(row);
    latest.set(classified.keyword_key, classified);
  }
  return [...latest.values()];
}

function particle(name: string, withFinal: string, withoutFinal: string) {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  return name + (code >= 0 && code <= 11171 && code % 28 !== 0 ? withFinal : withoutFinal);
}

type QuestionGroup = {
  treatmentSlugs: string[];
  modifier: KeywordModifier | null;
  searchVolume: number;
  shotVolumes: Map<number, number>;
};

function describeGroup(group: QuestionGroup) {
  const [name, otherName] = group.treatmentSlugs.map(treatmentQuestionName);
  switch (group.modifier) {
    case "effect": return `${name} 효과는 언제 나타나고, 얼마나 가나요?`;
    case "maintenance": return `${name}, 얼마마다 받아야 하나요?`;
    case "shots": {
      const shots = [...group.shotVolumes].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 2).map(([count]) => count).sort((a, b) => a - b);
      if (shots.length === 2) return `${name} ${shots[0]}샷과 ${shots[1]}샷, 무엇이 다른가요?`;
      if (shots.length === 1) return `${name} ${shots[0]}샷은 어떤 기준으로 결정하나요?`;
      return `${name} 샷수는 어떻게 결정하나요?`;
    }
    case "price": return `${name} 비용은 무엇에 따라 달라지나요?`;
    case "pain": return `${name} 많이 아픈가요? 마취는 어떻게 하나요?`;
    case "side_effects": return `${name} 후 붓기는 얼마나 가나요?`;
    case "comparison": return group.treatmentSlugs.length === 2
      ? `${particle(name, "과", "와")} ${otherName}, 무엇이 다른가요?`
      : `${group.treatmentSlugs.map(treatmentQuestionName).join("·")}, 무엇이 다른가요?`;
    case "type": return `${name} 종류가 많은데, 어떻게 고르나요?`;
    case "review": return `${name} 후기를 볼 때 어떤 기준을 확인해야 하나요?`;
    case "region": return `${name} 상담받을 병원을 고를 때 무엇을 확인해야 하나요?`;
    default: return `${particle(name, "은", "는")} 어떤 시술이고, 누구에게 맞나요?`;
  }
}

export function generateRootQuestions(rows: KeywordInput[]): RootQuestionInput[] {
  const groups = new Map<string, QuestionGroup>();
  for (const row of mergeKeywords([], rows)) {
    const classification = classifyKeyword(row.keyword);
    if (classification.excluded || !classification.treatment_slug) continue;
    const treatmentSlugs = classification.treatmentSlugs.slice().sort();
    // Comparison groups include the other device, so unrelated pairs never share a question.
    const groupKey = `${treatmentSlugs.join("+")}:${classification.modifier ?? "basic"}`;
    const group = groups.get(groupKey) ?? { treatmentSlugs, modifier: classification.modifier, searchVolume: 0, shotVolumes: new Map<number, number>() };
    const volume = row.pc_volume + row.mobile_volume;
    group.searchVolume += volume;
    for (const shots of classification.shots) group.shotVolumes.set(shots, (group.shotVolumes.get(shots) ?? 0) + volume);
    groups.set(groupKey, group);
  }

  return [...groups].flatMap(([group_key, group]): RootQuestionInput[] => {
    const question = describeGroup(group);
    return allowedQuestion(question) ? [{ group_key, question, treatment_slug: group.treatmentSlugs[0], treatment_slugs: group.treatmentSlugs, modifier: group.modifier, search_volume: group.searchVolume }] : [];
  }).sort((a, b) => b.search_volume - a.search_volume || a.group_key.localeCompare(b.group_key));
}

export function validateSeed(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 300 || value.includes("\0")) throw new Error("기준 키워드를 입력해 주세요.");
  return value.trim();
}

