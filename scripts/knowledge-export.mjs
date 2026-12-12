import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stripMotionMarkup } from "../lib/motion.ts";
import { SITE_URL } from "./site-url.mjs";
import { loadColumnContent } from "./column-content.mjs";

const { getPublishedColumns } = await loadColumnContent();

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..");
const questions = JSON.parse(await readFile(path.join(root, "content", "questions.json"), "utf8"));
const publishedQuestions = questions.filter((item) => item.status === "published" && item.consentPublic && item.answer);
const columns = getPublishedColumns().map((column) => ({
  id: `column:${column.slug}`,
  type: "column",
  title: stripMotionMarkup(column.title),
  summary: stripMotionMarkup(column.summary),
  sections: column.sections.map((section) => section.kind === "image" ? section : ({ ...section, heading: stripMotionMarkup(section.heading), body: section.body.map(stripMotionMarkup) })),
  judgement: {
    recommend: column.judgement.recommend.map(stripMotionMarkup),
    notRecommend: column.judgement.notRecommend.map(stripMotionMarkup),
  },
  faqs: column.faqs.map((faq) => ({ q: stripMotionMarkup(faq.q), a: stripMotionMarkup(faq.a) })),
  videoTranscript: column.video?.transcript ? stripMotionMarkup(column.video.transcript) : null,
  reviewedAt: column.reviewedAt ?? null,
  sourceUrl: `${SITE_URL}/column/${column.slug}`,
  approvedByDoctor: true,
}));
const qna = publishedQuestions.map((item) => ({
  id: `question:${item.id}`,
  type: "reader-question",
  question: item.question,
  answer: item.answer,
  sourceUrl: item.columnSlug ? `${SITE_URL}/column/${item.columnSlug}#reader-${item.id}` : SITE_URL,
  approvedByDoctor: item.approvedByDoctor,
  sourceColumns: item.sourceColumns,
  tags: item.tags,
}));
const targetDirectory = path.join(root, "docs", "knowledge");
await mkdir(targetDirectory, { recursive: true });
await writeFile(path.join(targetDirectory, "knowledge.json"), `${JSON.stringify({ generatedAt: new Date().toISOString(), items: [...columns, ...qna] }, null, 2)}\n`, "utf8");
console.log(`Exported ${columns.length} columns and ${qna.length} Q&A items.`);
