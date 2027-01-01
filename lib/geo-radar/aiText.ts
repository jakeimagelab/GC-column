import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { generateJSON, textConfig } from "@/lib/ai/text";
import type { AiErrorKind } from "@/lib/ai/errors";
import { reserveTextUsage, recordTextUsage } from "@/lib/ai/usage";
import { allowedQuestion, inferQuestionTopic } from "./keywordClassify";
import { extractClinicMentions } from "./entities";
import type { GeoBudget, GeoClinic } from "./measureTypes";
import type { RootQuestionInput } from "./types";

export async function extractClinicsWithTextAI(db: SupabaseClient, raw: string, clinics: GeoClinic[]) {
  const fallback = () => extractClinicMentions(raw, clinics);
  const config = textConfig("fast");
  if (!config.key || !raw.trim()) return fallback();
  try {
    // Even when measurement jobs have already completed, avoid additional
    // paid extraction calls after the configured GEO budget is exhausted.
    const { data: budget, error } = await db.rpc("geo_budget_status");
    const spent = Number((budget as GeoBudget | null)?.spent), limit = Number((budget as GeoBudget | null)?.limit);
    if (error || !Number.isFinite(spent) || !Number.isFinite(limit) || spent >= limit) return fallback();
    const reservation = await reserveTextUsage(db, config, null);
    if (!reservation.id) return fallback();
    const sample = raw.slice(0, 60000).normalize("NFKC");
    const result = await generateJSON(config, {
      instructions: "AI 검색 측정 응답에 실제 등장한 병원·의원·클리닉 이름만 원문 그대로 추출하세요. 지점명(명동점, 제주점, 언주역 등)이 붙어 있으면 반드시 포함하세요. 주소나 진료과명만으로 병원명을 추측하지 마세요. 응답에 등장하지 않은 이름은 제외하세요. 등장 순서대로 반환하세요.",
      input: sample, maxTokens: 4000, effort: "low", timeoutMs: 20_000, totalMs: 30_000,
      schema: { type: "object", additionalProperties: false, required: ["names"], properties: { names: { type: "array", maxItems: 80, items: { type: "string", minLength: 2, maxLength: 100 } } } },
      parse: value => {
        const names = [...new Set((value as { names: string[] }).names.map(name => name.trim()))];
        if (names.some(name => !sample.includes(name) || !name)) throw new Error("Name was not present in source response");
        return names;
      },
      fallback: () => [] as string[],
    });
    await recordTextUsage(db, reservation.id, result.usage);
    // This runs in a background job, so the reason goes to the server log.
    if (result.error) console.warn(`GEO clinic name extraction used the rule-based result: ${result.error}`);
    // The deterministic matcher remains responsible for ranking, snippets,
    // review flags and the correct Glory branch. AI supplies exact names only.
    return extractClinicMentions(raw, clinics, result.value);
  } catch { return fallback(); }
}

export function validQuestionRewrite(original: RootQuestionInput, question: string) {
  if (!allowedQuestion(question) || !/[?？]$/.test(question.trim())) return false;
  const actual = inferQuestionTopic(question), baseline = inferQuestionTopic(original.question);
  if (actual.treatmentSlugs.slice().sort().join("|") !== original.treatment_slugs.slice().sort().join("|")) return false;
  if (actual.modifier !== baseline.modifier) return false;
  // Shot counts and other numbers may never be invented or removed.
  return (question.match(/\d[\d,.]*/g) ?? []).join("|") === (original.question.match(/\d[\d,.]*/g) ?? []).join("|");
}

export async function phraseRootQuestions(db: SupabaseClient, candidates: RootQuestionInput[], actor: string): Promise<{ questions: RootQuestionInput[]; aiCount: number; error?: AiErrorKind }> {
  const config = textConfig("fast");
  if (!candidates.length || !config.key) return { questions: candidates, aiCount: 0 };
  const rewritten = new Map<string,string>();
  let error: AiErrorKind | undefined;
  // Keep the existing rate limit and the import action's execution window.
  // Groups that cannot be processed retain their deterministic questions.
  const deadline = Date.now() + 90_000;
  try {
    for (let offset = 0; offset < candidates.length && Date.now() < deadline - 20000; offset += 80) {
      const batch = candidates.slice(offset, offset + 80);
      const reservation = await reserveTextUsage(db, config, actor);
      if (!reservation.id) break;
      const byGroup = new Map(batch.map(candidate => [candidate.group_key, candidate]));
      const result = await generateJSON(config, {
        instructions: "규칙으로 생성된 질문을 환자가 상담할 때 쓰기 자연스러운 한국어 질문으로 다듬으세요. group_key는 원문 그대로 유지하고 질문 유형, 포함된 시술 이름, 숫자, 의미를 보존하세요. 다른 시술, 병원, 지역, 의료 사실, 효과 보장, 금액 질문을 새로 만들지 마세요. 원래 질문이 이미 적절하면 그대로 반환하세요.",
        input: JSON.stringify(batch.map(({ group_key, question, modifier }) => ({ group_key, question, modifier }))), maxTokens: 12_000, effort: "low", timeoutMs: 45_000, totalMs: deadline - Date.now(),
        schema: { type: "object", additionalProperties: false, required: ["questions"], properties: { questions: { type: "array", maxItems: 80, items: { type: "object", additionalProperties: false, required: ["group_key", "question"], properties: { group_key: { type: "string" }, question: { type: "string", maxLength: 180 } } } } } },
        parse: value => {
          const result = new Map<string, string>();
          for (const item of (value as { questions: { group_key: string; question: string }[] }).questions) {
            const original = byGroup.get(item.group_key);
            if (!original || result.has(item.group_key) || !validQuestionRewrite(original, item.question)) throw new Error("Invalid question rewrite");
            result.set(item.group_key, item.question.trim());
          }
          return result;
        },
        fallback: () => new Map<string, string>(),
      });
      await recordTextUsage(db, reservation.id, result.usage);
      error = result.error;
      if (result.fallback) break;
      for (const [group, question] of result.value) rewritten.set(group, question);
    }
    const questions = candidates.map(candidate => ({ ...candidate, question: rewritten.get(candidate.group_key) ?? candidate.question }));
    // Avoid merging otherwise unrelated search-volume groups by identical text.
    if (new Set(questions.map(candidate => candidate.question)).size !== questions.length) return { questions: candidates, aiCount: 0, error };
    return { questions, aiCount: rewritten.size, error };
  } catch { return { questions: candidates, aiCount: 0, error }; }
}
