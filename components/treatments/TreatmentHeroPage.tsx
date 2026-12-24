import { ColumnHeader } from "@/components/ColumnHeader";
import type { SiteContent } from "@/content/site-content-types";
import { doctor } from "@/content/site";
import { getCategory, getTreatmentCategoryPath } from "@/content/treatments";
import type { TreatmentHeroVisual } from "@/content/treatments/heroes";
import type { Treatment } from "@/content/types";
import { TreatmentFooter } from "./TreatmentFooter";
import { TreatmentHero } from "./TreatmentHero";
import styles from "./TreatmentDetailTemplate.module.css";

// Treatment pages without body sections yet: header, hero and footer only
// (heroOnlyTreatmentSlugs in content/treatments.ts).
export function TreatmentHeroPage({ treatment, visual, content, promotionOpen = false }: { treatment: Treatment; visual: TreatmentHeroVisual; content: SiteContent; promotionOpen?: boolean }) {
  return (
    <main className={styles.page}>
      <ColumnHeader content={content} variant="overlay" page="home" lightOnScroll promotionOpen={promotionOpen} heroTone={visual.tone} />
      <TreatmentHero
        visual={visual}
        categoryName={getCategory(treatment.categorySlug)?.name ?? treatment.categorySlug}
        categoryPath={getTreatmentCategoryPath(treatment.categorySlug)}
        kakaoUrl="https://pf.kakao.com/_xkRRPG"
      />
      <TreatmentFooter content={content} doctor={doctor} />
    </main>
  );
}
