const rules = [
  { term: "최고", reason: "비교 근거가 없는 최상급 표현입니다.", suggestion: "병원에서 사용하는 진료 기준을 설명합니다." },
  { term: "최초", reason: "객관적으로 확인할 수 있는 근거가 필요한 표현입니다.", suggestion: "도입한 시점과 현재 사용하는 장비를 설명합니다." },
  { term: "유일", reason: "다른 의료기관과의 독점적 차이를 주장하는 표현입니다.", suggestion: "이 병원의 진료 과정을 설명합니다." },
  { term: "100%", reason: "효과나 결과를 단정하는 수치입니다.", suggestion: "개인별로 예상 결과가 달라질 수 있습니다." },
  { term: "완벽", reason: "결과나 효과를 단정하는 표현입니다.", suggestion: "개인에 따라 경과가 달라질 수 있습니다." },
  { term: "보장", reason: "시술 결과를 확정하는 표현입니다.", suggestion: "상담에서 예상되는 효과와 한계를 설명합니다." },
  { term: "부작용 없", reason: "부작용 가능성을 배제하는 표현입니다.", suggestion: "시술 후 예상되는 반응과 주의사항을 설명합니다." },
  { term: "통증 없", reason: "통증 여부를 단정하는 표현입니다.", suggestion: "시술 중 느끼는 불편감은 개인에 따라 달라질 수 있습니다." },
  { term: "무통", reason: "모든 환자에게 통증이 없다는 인상을 줄 수 있습니다.", suggestion: "사용하는 통증 완화 방법을 설명합니다." },
  { term: "1위", reason: "순위의 기준과 근거가 필요한 비교 표현입니다.", suggestion: "확인 가능한 진료 정보를 적습니다." },
  { term: "특가", reason: "가격 혜택을 강조하는 문구는 별도의 광고 검토가 필요합니다." },
  { term: "전후 사진", reason: "치료 전후 사진은 별도의 광고 검토가 필요한 항목입니다.", suggestion: "장비 사진이나 시술 원리를 설명하는 그림을 사용합니다." },
] as const;

export const MEDICAL_AD_CAUTION_TERMS = rules.map(({ term }) => term);

export type AdRuleWarning = {
  term: (typeof rules)[number]["term"];
  index: number;
  match: string;
  reason: string;
  suggestion?: string;
};

export function findAdRuleWarnings(value: string): AdRuleWarning[] {
  return rules.flatMap((rule) => {
    const term = rule.term;
    const match = term === "전후 사진" ? /전\s*[·\-/]?\s*후\s*사진/.exec(value)?.[0] : term;
    const index = match ? value.indexOf(match) : -1;
    return match && index >= 0 ? [{ ...rule, index, match }] : [];
  });
}
