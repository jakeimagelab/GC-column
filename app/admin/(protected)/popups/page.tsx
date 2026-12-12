import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/adminColumnStore";
import { readAdminPopups, readPreviewPopups } from "@/lib/popupsRepo";
import { promotionStatus } from "@/lib/promotions";
import { getAdminPromotions, promotionRequestTime } from "@/lib/promotionsRepo";
import { PopupManager } from "./PopupManager";
import styles from "./popups.module.css";
import { AdminCard, PageHeader } from "@/app/admin/ui";

export const metadata: Metadata = { title: "메인 팝업" };

export default async function PopupsPage() {
  const { client } = await requireAdminPage();
  const [snapshot, promotions] = await Promise.all([
    (client ? readAdminPopups() : readPreviewPopups()).catch(() => null),
    getAdminPromotions().catch(() => []),
  ]);
  const promotionChoices = promotions.map(({ slug, title, ...event }) => ({
    slug, title, active: Boolean(event.thumb_image) && promotionStatus(event, promotionRequestTime()) === "live",
  }));

  return <div className={styles.page} data-admin-compact>
    {snapshot ? <PopupManager {...snapshot} promotionChoices={promotionChoices} /> : <>
      <PageHeader title="메인 팝업" />
      <AdminCard><p role="alert">팝업 목록을 불러오지 못했습니다. DB 마이그레이션과 서버 연결을 확인해 주세요.</p></AdminCard>
    </>}
  </div>;
}
