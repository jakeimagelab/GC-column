import { access, readFile } from "node:fs/promises";
import { loadEnvFile } from "node:process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { loadColumnContent } from "./column-content.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
if (args.some((arg) => arg !== "--dry-run")) {
  throw new Error("Usage: node scripts/migrate-to-supabase.mjs [--dry-run]");
}

const { columns } = await loadColumnContent();

const questions = JSON.parse(await readFile(path.join(root, "content/questions.json"), "utf8"));
const settings = JSON.parse(await readFile(path.join(root, "content/site-content.json"), "utf8"));
const imagePath = /\/uploads\/[\w.%/\-]+\.(?:avif|gif|jpe?g|png|svg|webp)(?![\w.%/\-])/gi;
const contentTypes = {
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

function rewriteImages(value, rewrite) {
  if (typeof value === "string") return value.replace(imagePath, rewrite);
  if (Array.isArray(value)) return value.map((item) => rewriteImages(item, rewrite));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rewriteImages(item, rewrite)]));
  }
  return value;
}

const images = new Map();
function collectImage(src) {
  const key = decodeURIComponent(src.slice(1));
  if (key.split("/").some((part) => part === ".." || part === "." || !part)) {
    throw new Error(`Invalid local upload path: ${src}`);
  }
  images.set(src, key);
  return src;
}

for (const column of columns) rewriteImages(column, collectImage);
for (const key of images.values()) await access(path.join(root, "public", key));
if (new Set(columns.map((column) => column.slug)).size !== columns.length ||
    new Set(questions.map((question) => question.id)).size !== questions.length) {
  throw new Error("Duplicate column slugs or question IDs in the source data.");
}

const published = columns.filter((column) => column.status === "published").length;
console.log(`칼럼 ${columns.length}건 (발행 ${published}, 초안 ${columns.length - published}) · 질문 ${questions.length}건 · 설정 1건 · 이미지 ${images.size}개`);
if (dryRun) {
  console.log("Dry run: 원본과 이미지 경로를 확인했습니다. 원격 요청은 보내지 않았습니다.");
} else {
  for (const envFile of [".env.local", ".env"]) {
    try {
      loadEnvFile(path.join(root, envFile));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before importing.");

  const client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const bucket = client.storage.from("column-images");
  for (const key of new Set(images.values())) {
    const { error } = await bucket.upload(key, await readFile(path.join(root, "public", key)), {
      contentType: contentTypes[path.extname(key).toLowerCase()],
      upsert: true,
    });
    if (error) throw new Error(`Image upload failed for ${key}: ${error.message}`);
  }

  const columnRows = columns.map((column) => {
    const data = rewriteImages(column, (src) => bucket.getPublicUrl(images.get(src)).data.publicUrl);
    return {
      slug: data.slug,
      status: data.status,
      title: data.title,
      category_slug: data.categorySlug,
      treatment_slugs: data.treatmentSlugs,
      concerns: data.concerns,
      data,
      meta_title: data.metaTitle ?? null,
      meta_description: data.metaDescription ?? null,
      keywords: data.keywords,
      og_image: data.ogImage ?? null,
      published_at: data.publishedAt ?? null,
      updated_at: data.updatedAt ?? data.publishedAt ?? new Date().toISOString(),
      reviewed_at: data.reviewedAt ?? null,
    };
  });

  const questionRows = questions.map((question) => ({
    id: question.id,
    column_slug: question.columnSlug,
    question: question.question,
    created_at: question.createdAt,
    status: question.status,
    consent_privacy: question.consentPrivacy,
    consent_public: question.consentPublic,
    answer: question.answer,
    answered_at: question.answeredAt,
    answered_by: question.answeredBy,
    approved_by_doctor: question.approvedByDoctor,
    source_columns: question.sourceColumns,
    tags: question.tags,
  }));

  for (const [table, rows, onConflict] of [
    ["columns", columnRows, "slug"],
    ["reader_questions", questionRows, "id"],
    ["site_settings", [{ key: "site_content", value: settings }], "key"],
  ]) {
    if (!rows.length) continue;
    const { error } = await client.from(table).upsert(rows, { onConflict, ignoreDuplicates: true });
    if (error) throw new Error(`Import failed for ${table}: ${error.message}`);
  }
  console.log("이전 완료. 이미 존재하는 DB 행은 보존했습니다.");
}
