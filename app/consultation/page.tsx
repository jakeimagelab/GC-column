import type { Metadata } from "next";
import { SiteFooter } from "@/components/SiteFooter";
import { ColumnHeader } from "@/components/ColumnHeader";
import { ConsultationGuide } from "@/components/ConsultationGuide";
import { FloatingQuickMenu } from "@/components/FloatingQuickMenu";
import { getText } from "@/content/site-content-types";
import { readConsultationGuide } from "@/lib/consultationStore";
import { readPublicSiteContent, readSiteContent } from "@/lib/contentStore";
import { getColumnCategorySlugs } from "@/lib/columnsRepo";
import { hasLivePromotions } from "@/lib/promotionsRepo";
import { buildPublicMetadata } from "@/lib/seoSettings";
import styles from "./page.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const content = await readSiteContent();
  return buildPublicMetadata(content, {
    title: getText(content, "consultation.seo.title"),
    description: getText(content, "consultation.seo.description"),
    pathname: "/consultation",
    noIndex: true,
  });
}

export default async function ConsultationPage() {
  const [content, guide, promotionOpen, columnCategories] = await Promise.all([readPublicSiteContent(), readConsultationGuide(), hasLivePromotions(), getColumnCategorySlugs()]);

  const publicTreatments = guide.status === "published"
    ? guide.treatments.filter((treatment) => Boolean(treatment.doctorApprovedAt))
    : [];

  return (
    <main className="pageFrame">
      <ColumnHeader content={content} page="detail" columnBadge={false} lightOnScroll promotionOpen={promotionOpen} columnCategories={columnCategories} />
      <section className={styles.hero}>
        <span>PRE-VISIT GUIDE</span>
        <h1>{getText(content, "consultation.hero.title")}</h1>
        <p>{getText(content, "consultation.hero.description")}</p>
        <p>정보 제공용이며 입력 내용은 저장하지 않습니다.</p>
      </section>
      <ConsultationGuide content={content} treatments={publicTreatments} />
      <SiteFooter content={content} />
      <FloatingQuickMenu content={content} compact promotionOpen={promotionOpen} />
    </main>
  );
}
