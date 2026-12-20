import { loadEnvFile } from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { computeLineGroups } from "../lib/lineBreakGroups.ts";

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

const { data: rows, error } = await client.from("columns").select("id,slug,updated_at,data");
if (error) throw new Error(`칼럼을 불러오지 못했습니다: ${error.message}`);

let columnCount = 0;
let paragraphCount = 0;
let skipped = 0;

for (const row of rows) {
  const sections = (row.data.sections ?? []).map((section) => {
    if (section.kind === "image" || !Array.isArray(section.body)) return section;
    paragraphCount += section.body.length;
    return { ...section, lineGroups: section.body.map((paragraph) => computeLineGroups(paragraph)) };
  });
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

console.log(`${dryRun ? "[dry-run] " : ""}칼럼 ${columnCount}건 · 문단 ${paragraphCount}개에 lineGroups 계산${dryRun ? " (쓰기 없음)" : ` 완료, 건너뜀 ${skipped}건`}`);
