import { loadEnvFile } from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { computeClauseBreaks } from "../lib/lineBreakGroups.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
if (args.some((arg) => arg !== "--dry-run")) {
  throw new Error("Usage: node scripts/line-groups.mjs [--dry-run]");
}

for (const envFile of [".env.local", ".env"]) {
  try {
    loadEnvFile(path.join(root, envFile));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!url || !serviceKey) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running.");

const client = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const openaiKey = process.env.OPENAI_API_KEY?.trim() || "";
const openaiModel = process.env.OPENAI_MODEL?.trim() || "gpt-6.2-sol";

// Optional AI correction: ask only for which rule-based clauses to MERGE
// (as index pairs), never for rewritten text. If the merged result doesn't
// reconstruct the sentence byte-for-byte, the AI suggestion is discarded
// and the rule-based clauses are kept as-is.
async function correctClauses(sentence, ruleBasedClauses) {
  if (!openaiKey || ruleBasedClauses.length < 2) return ruleBasedClauses;
  try {
    const signal = AbortSignal.timeout(45_000);
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      cache: "no-store",
      signal,
      headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: openaiModel,
        store: false,
        max_output_tokens: 500,
        instructions: "한국어 문장이 쉼표/어미 기준 규칙으로 나뉜 구절 목록이 주어진다. 의미상 한 구절로 붙여 읽는 게 더 자연스러운 인접 구절 쌍이 있으면 그 인덱스 쌍만 JSON으로 반환한다. 텍스트를 다시 쓰지 않는다.",
        input: JSON.stringify({ sentence, clauses: ruleBasedClauses }),
        text: {
          format: {
            type: "json_schema",
            name: "clause_merges",
            strict: true,
            schema: {
              type: "object",
              properties: { merges: { type: "array", items: { type: "array", items: { type: "integer" }, minItems: 2, maxItems: 2 } } },
              required: ["merges"],
              additionalProperties: false,
            },
          },
        },
      }),
    });
    if (!response.ok) return ruleBasedClauses;
    const body = await response.json();
    const output = body.output?.flatMap((item) => item.content ?? []).find((c) => c.type === "output_text")?.text;
    if (!output) return ruleBasedClauses;
    const { merges } = JSON.parse(output);
    if (!Array.isArray(merges)) return ruleBasedClauses;

    const merged = [...ruleBasedClauses];
    for (const [a, b] of merges.sort((x, y) => y[0] - x[0])) {
      if (!Number.isInteger(a) || !Number.isInteger(b) || b !== a + 1 || a < 0 || b >= merged.length) continue;
      merged.splice(a, 2, merged[a] + merged[b]);
    }
    return merged.join("") === ruleBasedClauses.join("") ? merged : ruleBasedClauses;
  } catch {
    return ruleBasedClauses;
  }
}

const { data: rows, error } = await client.from("columns").select("id,slug,updated_at,data");
if (error) throw new Error(`칼럼을 불러오지 못했습니다: ${error.message}`);

let columnCount = 0;
let paragraphCount = 0;
let skipped = 0;

for (const row of rows) {
  const sections = [];
  for (const section of row.data.sections ?? []) {
    if (section.kind === "image" || !Array.isArray(section.body)) {
      sections.push(section);
      continue;
    }
    paragraphCount += section.body.length;
    const clauseBreaks = [];
    for (const paragraph of section.body) {
      const ruleBased = computeClauseBreaks(paragraph);
      clauseBreaks.push(await correctClauses(paragraph, ruleBased));
    }
    sections.push({ ...section, clauseBreaks });
  }
  columnCount++;
  if (dryRun) continue;

  const nextData = { ...row.data, sections };
  const { data: updated, error: updateError } = await client.from("columns")
    .update({ data: nextData }).eq("id", row.id).eq("updated_at", row.updated_at).select("id");
  if (updateError) throw new Error(`업데이트 실패 (${row.slug}): ${updateError.message}`);
  if (!updated.length) {
    skipped++;
    console.warn(`건너뜀 (동시 수정 감지): ${row.slug}`);
  }
}

console.log(`${dryRun ? "[dry-run] " : ""}칼럼 ${columnCount}건 · 문단 ${paragraphCount}개에 clauseBreaks 계산${openaiKey ? " (AI 보정 적용)" : " (규칙 기반만)"}${dryRun ? " (쓰기 없음)" : ` 완료, 건너뜀 ${skipped}건`}`);
