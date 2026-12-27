import type { ReactNode } from "react";
import { ColumnHeader } from "@/components/ColumnHeader";
import { FloatingQuickMenu } from "@/components/FloatingQuickMenu";
import { SiteFooter } from "@/components/SiteFooter";
import { getText, type SiteContent } from "@/content/site-content-types";
import { getColumnCategorySlugs } from "@/lib/columnsRepo";
import { getActivePromotions } from "@/lib/promotionsRepo";
import styles from "./promotion.module.css";

export const treatmentNotice = "시술 결과는 개인에 따라 다를 수 있으며, 부작용이 발생할 수 있습니다.";

export function PromotionBooking({ url, className = "" }: { url: string; className?: string }) {
  return <a className={`${styles.booking} ${className}`} href={url} target="_blank" rel="noopener noreferrer"
    data-contact-type="reservation"><span aria-hidden="true">N</span>네이버 예약하기</a>;
}

export async function PromotionFrame({ content, children, sticky, lightOnScroll = false }: { content: SiteContent; children: ReactNode; sticky?: ReactNode; lightOnScroll?: boolean }) {
  const [promotions, columnCategories] = await Promise.all([getActivePromotions(), getColumnCategorySlugs()]);
  const promotionOpen = promotions.length > 0;
  const bookingUrl = getText(content, "common.quick.reserveUrl").trim();
  return <div className={`pageFrame ${styles.page} ${sticky ? styles.withSticky : ""}`}>
    <ColumnHeader content={content} page="promotion" bookingUrl={bookingUrl} lightOnScroll={lightOnScroll} promotionOpen={promotionOpen} columnCategories={columnCategories} />
    <main>{children}</main>
    <SiteFooter content={content} />
    {sticky}
    <FloatingQuickMenu content={content} hideMobile={Boolean(sticky)} promotionOpen={promotionOpen} />
  </div>;
}
