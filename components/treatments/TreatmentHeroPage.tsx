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
export function TreatmentHeroPage({ treatment, visual, content, promotionOpen = false, columnCategories }: { treatment: Treatment; visual: TreatmentHeroVisual; content: SiteContent; promotionOpen?: boolean; columnCategories?: readonly string[] }) {
  return (
    <>
      {/* Outside <main>: its overflow: clip can carry the fixed header away on iPhones. */}
      <ColumnHeader content={content} variant="overlay" page="home" lightOnScroll promotionOpen={promotionOpen} heroTone={visual.tone} columnCategories={columnCategories} />
      <main className={styles.page}>
        <TreatmentHero
          visual={visual}
          categoryName={getCategory(treatment.categorySlug)?.name ?? treatment.categorySlug}
          categoryPath={getTreatmentCategoryPath(treatment.categorySlug)}
          kakaoUrl="https://pf.kakao.com/_xkRRPG"
        />
        <TreatmentFooter content={content} doctor={doctor} />
      </main>
    </>
  );
}
