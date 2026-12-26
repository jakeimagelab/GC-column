import { getPublishedColumns } from "@/lib/columnsRepo";
import { getText } from "@/content/site-content-types";
import { concernsPage } from "@/content/concerns";
import { SITE_URL } from "@/content/site";
import { getPublicTreatmentDetails } from "@/content/treatments/index";
import { getTreatmentShortAnswer } from "@/content/treatments/public";
import { readSiteContent } from "@/lib/contentStore";
import { getSiteSettings, readGeoProfile } from "@/lib/siteSettings";
import { approvedSetting } from "@/lib/siteSettingsModel";
import { stripMotionMarkup } from "@/lib/motion";

export const dynamic = "force-static";

export async function GET() {
  const [content, { geo }] = await Promise.all([readSiteContent(), getSiteSettings()]);
  const profile = readGeoProfile(content, geo, true);
  const columns = (await getPublishedColumns()).map((column) => `- [${stripMotionMarkup(column.title)}](${SITE_URL}/column/${column.slug}): ${stripMotionMarkup(column.summary)}`);
  const treatments = getPublicTreatmentDetails().map((treatment) => {
    const answer = getTreatmentShortAnswer(treatment);
    const link = `- [${treatment.name}](${SITE_URL}/treatments/${treatment.category}/${treatment.slug})`;
    return answer ? `${link}: ${stripMotionMarkup(answer.answer)}` : link;
  });
  const body = [
    `# ${profile.clinicName || "글로리의원"}`, "", profile.introduction, "",
    `## 원장\n\n- [${[profile.doctorRole, profile.doctorName].filter(Boolean).join(" ") || "원장 소개"}](${SITE_URL}/doctor/lee-ho): ${approvedSetting(getText(content, "doctor.philosophy")) ?? ""}`,
    "", `## ${concernsPage.title}`, "", `- [${concernsPage.title}](${SITE_URL}${concernsPage.path}): ${concernsPage.description}`,
    "", "## 주요 칼럼", "", ...columns, "", `- [전체 칼럼](${SITE_URL}/column)`,
    "", "## 시술 상세 안내", "", ...treatments,
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
