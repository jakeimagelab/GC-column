import type { Metadata } from "next";
import { AdminCard, PageHeader } from "@/app/admin/ui";
import { isTreatmentPageVisible, treatments } from "@/content/treatments";
import { requireAdminPage } from "@/lib/adminColumnStore";
import { getAdminPromotions, getPromotionRelatedColumns, promotionRequestTime } from "@/lib/promotionsRepo";
import { PromotionManager } from "./PromotionManager";

export const metadata: Metadata = { title: "프로모션" };

async function readColumnOptions() {
  try {
    return (await getPromotionRelatedColumns()).map(({ slug, title }) => ({ value: slug, label: title }));
  } catch (error) {
    console.error("Promotion column options could not be loaded", error);
    return null;
  }
}

export default async function AdminPromotionsPage() {
  await requireAdminPage();
  const [promotions, columnOptions] = await Promise.all([getAdminPromotions().catch(() => null), readColumnOptions()]);
  if (!promotions) return <>
    <PageHeader title="프로모션" />
    <AdminCard>목록을 불러올 수 없습니다. 0007 프로모션 마이그레이션과 DB 연결을 확인해 주세요.</AdminCard>
  </>;
  return <PromotionManager promotions={promotions} now={promotionRequestTime()}
    treatmentOptions={treatments.filter(({ slug }) => isTreatmentPageVisible(slug)).map(({ slug, name }) => ({ value: slug, label: name }))}
    columnOptions={columnOptions} />;
}
