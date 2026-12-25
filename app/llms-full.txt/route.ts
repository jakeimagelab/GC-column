import { getPublishedColumns } from "@/lib/columnsRepo";
import type { Column } from "@/content/types";
import { SITE_URL } from "@/content/site";
import { getPublicTreatmentDetails } from "@/content/treatments/index";
import { getTreatmentShortAnswer } from "@/content/treatments/public";
import { readSiteContent } from "@/lib/contentStore";
import { getSiteSettings, readGeoProfile } from "@/lib/siteSettings";
import { approvedSetting } from "@/lib/siteSettingsModel";
import { stripMotionMarkup } from "@/lib/motion";
import { sectionParagraphs } from "@/lib/sectionText";

export const dynamic = "force-static";

function columnMarkdown(column: Column) {
  const sections = column.sections.map((section) => {
    if (section.kind === "image") {
      return `![${stripMotionMarkup(section.alt)}](${new URL(section.src, SITE_URL).href})\n\n*${stripMotionMarkup(section.caption)}*`;
    }
    const table = section.table ? [
      `| ${section.table.head.map(stripMotionMarkup).join(" | ")} |`,
      `| ${section.table.head.map(() => "---").join(" | ")} |`,
      ...section.table.rows.map((row) => `| ${row.map(stripMotionMarkup).join(" | ")} |`),
    ].join("\n") : "";
    const publicBody = sectionParagraphs(section).flatMap(paragraph => approvedSetting(paragraph) || []);
    return [`## ${stripMotionMarkup(section.heading)}`, "", ...publicBody.map(stripMotionMarkup), "", table].filter(Boolean).join("\n");
  }).join("\n\n");
  const faqs = column.faqs
    .filter((faq) => !faq.needsReview && approvedSetting(faq.q) && approvedSetting(faq.a))
    .map((faq) => `### ${stripMotionMarkup(faq.q)}\n\n${stripMotionMarkup(faq.a)}`)
    .join("\n\n");
  return `# ${stripMotionMarkup(column.title)}\n\n- URL: ${SITE_URL}/column/${column.slug}\n- 작성자: ${stripMotionMarkup(column.author)}\n- 발행일: ${column.publishedAt}\n\n## 이 글의 핵심\n\n${stripMotionMarkup(column.summary)}\n\n${column.keyPoints.map((point) => `- ${stripMotionMarkup(point)}`).join("\n")}\n\n${sections}\n\n## 자주 묻는 질문\n\n${faqs}`;
}

export async function GET() {
  const [content, { geo }, published] = await Promise.all([readSiteContent(), getSiteSettings(), getPublishedColumns()]);
  const profile = readGeoProfile(content, geo, true);
  const profileIntro = [`# ${profile.clinicName || "글로리의원"}`, profile.introduction].filter(Boolean).join("\n\n");
  const columns = published.map(columnMarkdown);
  const treatments = getPublicTreatmentDetails().map((treatment) => {
    const answer = getTreatmentShortAnswer(treatment);
    return [
      `# ${treatment.name}`,
      `- URL: ${SITE_URL}/treatments/${treatment.category}/${treatment.slug}`,
      answer && `## ${answer.question}\n\n${stripMotionMarkup(answer.answer)}`,
    ].filter(Boolean).join("\n\n");
  });
  return new Response([profileIntro, ...columns, ...treatments].join("\n\n---\n\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
