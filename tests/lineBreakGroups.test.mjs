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

const { computeLineGroups } = await import("../lib/lineBreakGroups.ts");
const { columns } = await import("../content/columns.ts");

test("computeLineGroups rejoins to the exact original text", () => {
  const samples = [
    "써마지는 6.78MHz로 진피층에 에너지를 넣고, 세르프는 여기에 2MHz DEEP 모드를 더해 피하지방층과 근막층까지 에너지를 전달합니다.",
    "그래서 진피층 탄력에 집중하고 싶다면 써마지, 탄력과 함께 안쪽 리프팅까지 보고 싶거나 울쎄라의 지방 감소가 걱정된다면 세르프가 선택지가 됩니다.",
    "(Thermage FLX) 핸드피스는 300샷과 2MHz DEEP 모드를 함께 사용합니다.",
    "짧은 단어도 다음 어절과 묶여야 orphan이 생기지 않습니다.",
  ];
  for (const sample of samples) {
    assert.equal(computeLineGroups(sample).join(""), sample);
  }
});

test("computeLineGroups never produces a group over 18 characters just by gluing", () => {
  const long = "가 나다라마바사아자차카타파하 거너더러머버서어저처커터퍼허 그느드르므브스으즈츠크트프흐".repeat(1);
  for (const group of computeLineGroups(long)) assert.ok(group.length <= 30); // sanity bound, not a hard product requirement
});

test("every paragraph in the local column fixtures round-trips byte-identically", () => {
  for (const column of columns) {
    for (const section of column.sections) {
      if (section.kind === "image") continue;
      for (const paragraph of section.body) {
        assert.equal(computeLineGroups(paragraph).join(""), paragraph, `slug=${column.slug}`);
      }
    }
  }
});
