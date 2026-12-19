import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import test from "node:test";

const root = new URL("../", import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) return next(new URL(`${specifier.slice(2)}.ts`, root).href, context);
  if (specifier.startsWith(".") && context.parentURL?.startsWith(root.href) && !path.extname(specifier)) {
    const candidate = new URL(`${specifier}.ts`, context.parentURL);
    if (existsSync(fileURLToPath(candidate))) return next(candidate.href, context);
  }
  return next(specifier, context);
} });

const { classifyKeyword, allowedQuestion } = await import("../lib/geo-radar/keywordClassify.ts");
const { keywordVolume, mergeKeywords, generateRootQuestions } = await import("../lib/geo-radar/keywordQuestions.ts");
const { buildRecommendations, relatedFaqs } = await import("../lib/geo-radar/recommendQuestions.ts");

function keyword(value, pc, mobile = 0) {
  return { ...keywordVolume(value, pc, mobile, "높음"), seed: "써마지", source: "excel_upload" };
}

test("Excel counts, treatment aliases and excluded searches", () => {
  assert.deepEqual(keywordVolume("써마지", "1,300", "< 10", "높음"), {
    keyword: "써마지", pc_volume: 1300, mobile_volume: 5, competition: "높음", is_low_volume: true,
  });
  assert.equal(classifyKeyword("아이써마지효과").treatment_slug, "thermage-flx");
  assert.equal(classifyKeyword("XERF").treatment_slug, "xerf");
  assert.equal(classifyKeyword("온다리프팅").treatment_slug, "onda");
  for (const value of ["덴서티", "볼뉴머", "쥬베룩", "강남역피부과", "울쎄라셀린의원", "울쎄라볼뉴머효과"]) {
    assert.equal(classifyKeyword(value).treatment_slug, null, value);
  }
  assert.equal(classifyKeyword("울쎄라전후사진").excluded, true);
  assert.equal(allowedQuestion("울쎄라 최고 효과는?"), false);
  assert.equal(allowedQuestion("울쎄라 가격은 얼마인가요?"), false);
});

test("latest keyword values replace duplicates and aggregate shot counts", () => {
  const first = [keyword("써마지600샷가격", 100, 700), keyword("써마지300샷", 100, 600)];
  const changed = [keyword("써마지 600샷가격", 100, 900), keyword("써마지효과", 200, 1000), keyword("써마지전후", 9000)];
  const rows = mergeKeywords(first, changed);
  assert.equal(rows.length, 4);
  const questions = generateRootQuestions(rows);
  assert.deepEqual(questions.map(({ modifier, search_volume, question }) => [modifier, search_volume, question]), [
    ["shots", 1700, "써마지 300샷과 600샷, 무엇이 다른가요?"],
    ["effect", 1200, "써마지 효과는 언제 나타나고, 얼마나 가나요?"],
  ]);
});

test("urgent, uncovered searches, inbox and approved variants are prioritized", () => {
  const generated = generateRootQuestions([
    keyword("울쎄라효과", 950), keyword("울쎄라가격", 400), keyword("울쎄라300샷", 1200),
    keyword("울쎄라통증", 100), keyword("써마지효과", 700), keyword("온다리프팅", 5000),
  ]);
  const roots = generated.map((root, index) => ({ ...root, id: String(index), source: "naver", status: "draft", measured_at: null, glory_mentioned: null }));
  const urgent = roots.find(({ modifier }) => modifier === "pain");
  urgent.measured_at = "2026-12-19T00:00:00Z";
  urgent.glory_mentioned = false;
  const effect = roots.find(({ treatment_slug, modifier }) => treatment_slug === "ulthera-prime" && modifier === "effect");
  const variants = [
    { id: "approved", root_question_id: effect.id, question: "울쎄라 효과가 언제부터 나타날까요?", status: "approved", intent: "상황", search_volume: 50 },
    { id: "draft", root_question_id: effect.id, question: "울쎄라 효과가 궁금해요", status: "draft", intent: "대상", search_volume: 9000 },
  ];
  const readers = [{ id: "r1", question: "울쎄라 받고 볼이 꺼질까 봐 걱정돼요", column_slug: null }];
  const columns = [{ slug: "draft", column: { title: "울쎄라 300샷과 400샷", treatmentSlugs: ["ulthera-prime"], sections: [], faqs: [] } }];
  const { recommendations, related } = buildRecommendations(roots, variants, readers, columns);
  assert.equal(recommendations[0].kind, "urgent");
  assert.equal(recommendations[1].treatmentSlugs[0], "onda");
  assert.ok(recommendations.find(({ modifier }) => modifier === "shots").similar);
  assert.ok(recommendations.findIndex(({ kind }) => kind === "reader") < recommendations.findIndex(({ id }) => id === "variant:approved"));
  assert.ok(!recommendations.some(({ id }) => id === "variant:draft"));
  const faqs = relatedFaqs(related, effect.treatment_slugs, effect.question);
  assert.ok(faqs.length <= 5 && !faqs.some(({ question }) => question === effect.question));
  assert.ok(faqs.every((item, index) => !index || faqs[index - 1].searchVolume >= item.searchVolume));
});
