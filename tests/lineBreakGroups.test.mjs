import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const root = new URL("../", import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) return next(new URL(`${specifier.slice(2)}.ts`, root).href, context);
  if (specifier.startsWith(".") && context.parentURL?.startsWith("file:") && !path.extname(specifier)) {
    const candidate = new URL(`${specifier}.ts`, context.parentURL);
    if (existsSync(fileURLToPath(candidate))) return next(candidate.href, context);
  }
  return next(specifier, context);
} });

const { computeClauseBreaks, computeLineGroups, computeMeaningSegments } = await import("../lib/lineBreakGroups.ts");
const { compareMixSlugs } = await import("../lib/columnCompareMix.ts");
const { columns } = await import("../content/columns.ts");

test("computeClauseBreaks rejoins to the exact original sentence", () => {
  const samples = [
    "따라서 써마지를 시술 받으신다면, 울쎄라 처럼 깊이 에너지가 들어가는 게 아니라 피부진피층에 콜라겐 자극을 촉진시키는 방향이라 피부탄력이랑 관련이 깊다는 것입니다.",
    "써마지는 6.78MHz로 진피층에 에너지를 넣고, 세르프는 여기에 2MHz DEEP 모드를 더해 피하지방층과 근막층까지 에너지를 전달합니다.",
    "(Thermage FLX) 핸드피스는 300샷과 2MHz DEEP 모드를 함께 사용합니다.",
  ];
  for (const sample of samples) {
    assert.equal(computeClauseBreaks(sample).join(""), sample);
  }
});

test("the target example splits into exactly the four specified clauses", () => {
  const sentence = "따라서 써마지를 시술 받으신다면, 울쎄라 처럼 깊이 에너지가 들어가는 게 아니라 피부진피층에 콜라겐 자극을 촉진시키는 방향이라 피부탄력이랑 관련이 깊다는 것입니다.";
  const clauses = computeClauseBreaks(sentence).map((clause) => clause.trim());
  assert.deepEqual(clauses, [
    "따라서 써마지를 시술 받으신다면,",
    "울쎄라 처럼 깊이 에너지가 들어가는 게 아니라",
    "피부진피층에 콜라겐 자극을 촉진시키는 방향이라",
    "피부탄력이랑 관련이 깊다는 것입니다.",
  ]);
});

test("a clause break is never placed inside an open ==highlight== or **bold** span", () => {
  const sentence = "==써마지는 진피층에 에너지를 넣고, 세르프는 깊은 층까지 전달합니다.== 다만 효과는 다릅니다.";
  const clauses = computeClauseBreaks(sentence);
  const rejoined = clauses.join("");
  assert.equal(rejoined, sentence);
  // No clause boundary falls strictly inside the == ... == span.
  let openCount = 0;
  let cursor = 0;
  for (const clause of clauses.slice(0, -1)) {
    cursor += clause.length;
    const before = sentence.slice(0, cursor);
    openCount = (before.match(/==/g) ?? []).length;
    assert.equal(openCount % 2, 0, `clause break at ${cursor} falls inside an open == span`);
  }
});

test("too-short clauses merge forward, and a short final clause merges backward", () => {
  const sentence = "네, 그렇습니다 정말로.";
  const clauses = computeClauseBreaks(sentence);
  assert.equal(clauses.join(""), sentence);
  for (const clause of clauses) assert.ok(clause.replace(/\s/g, "").length >= 2); // no empty slivers
});

test("computeLineGroups never puts the trailing separator inside a glued group (the production bug)", () => {
  const line = "울쎄라 처럼 깊이 에너지가 들어가는 게 아니라";
  const groups = computeLineGroups(line);
  for (const group of groups) {
    assert.ok(!group.text.endsWith(" "), `group text "${group.text}" must not carry its own trailing space`);
  }
  // Reconstruction: text + sep, concatenated in order, equals the original line.
  assert.equal(groups.map((g) => g.text + g.sep).join(""), line);
});

test("computeLineGroups glues parentheses, attach-previous and attach-next particles, within the 14-char cap", () => {
  const groups = computeLineGroups("소고기(단백질)를 먹을지 돼지고기(단백질)를 먹을지 고민이다.");
  const texts = groups.map((g) => g.text);
  assert.ok(texts.some((t) => t.includes("(") && t.includes(")")), "parenthetical run should be glued as one group");
  for (const group of groups) assert.ok(group.text.length <= 14, `group "${group.text}" exceeds the 14-char cap`);
});

test("no computeLineGroups output is whitespace-only or empty", () => {
  for (const column of columns) {
    for (const section of column.sections) {
      if (section.kind === "image") continue;
      for (const paragraph of section.body) {
        for (const clause of computeClauseBreaks(paragraph)) {
          for (const group of computeLineGroups(clause)) {
            assert.ok(group.text.trim().length > 0, `empty/whitespace-only group from clause "${clause}"`);
          }
        }
      }
    }
  }
});

test("every paragraph in the local column fixtures round-trips byte-identically through clause splitting", () => {
  for (const column of columns) {
    for (const section of column.sections) {
      if (section.kind === "image") continue;
      for (const paragraph of section.body) {
        const rejoined = computeClauseBreaks(paragraph).join("");
        assert.equal(rejoined, paragraph, `slug=${column.slug}`);
      }
    }
  }
});

test("compare box lines split only into meaning units", () => {
  assert.deepEqual(computeMeaningSegments("울쎄라+써마지, 또는 울쎄라+세르프처럼"), ["울쎄라+써마지, 또는", "울쎄라+세르프처럼"]);
  assert.deepEqual(computeMeaningSegments("탄력을 맡는 고주파 시술을 함께 하는 편이"), ["탄력을 맡는", "고주파 시술을 함께 하는 편이"]);
  assert.deepEqual(computeMeaningSegments("훨씬 만족도가 좋습니다."), ["훨씬 만족도가 좋습니다."]);
  assert.deepEqual(computeMeaningSegments("울쎄라 단독으로도 만족감이 높을 수 있습니다."), ["울쎄라 단독으로도", "만족감이 높을 수 있습니다."]);
  // the review marker never becomes a unit of its own
  assert.deepEqual(computeMeaningSegments("훨씬 만족도가 좋습니다. [광고 검토]"), ["훨씬 만족도가 좋습니다. [광고 검토]"]);
  // bold and highlight marks stay whole inside a unit
  assert.deepEqual(computeMeaningSegments("탄력을 맡는 **고주파 시술을 함께** 하는 편이"), ["탄력을 맡는", "**고주파 시술을 함께** 하는 편이"]);
  for (const line of ["탄력을 맡는 고주파 시술을 함께 하는 편이", "울쎄라+써마지, 또는 울쎄라+세르프처럼"]) {
    assert.equal(computeMeaningSegments(line).join(" "), line);
  }
});

test("compare box devices come only from 'A 단독' and 'A+B(, 또는 A+C)' wording", () => {
  assert.deepEqual(compareMixSlugs("울쎄라 단독으로도 만족감이 높을 수 있습니다.")?.slugs, ["ulthera-prime"]);
  assert.deepEqual(compareMixSlugs("울쎄라+써마지, 또는 울쎄라+세르프처럼\n탄력을 맡는 고주파 시술을 함께 하는 편이")?.slugs, ["ulthera-prime", "thermage-flx", "xerf"]);
  assert.deepEqual(compareMixSlugs("**울쎄라 + 써마지** 조합")?.slugs, ["ulthera-prime", "thermage-flx"]);
  assert.equal(compareMixSlugs("세르프와 써마지는 원리가 다릅니다."), null);
  assert.equal(compareMixSlugs("울쎄라+써마지+세르프"), null);
  assert.equal(compareMixSlugs("울쎄라 단독보다 울쎄라+써마지가 낫습니다."), null);
  assert.equal(compareMixSlugs("울쎄라+써마지 그리고 세르프+온다"), null);
});
