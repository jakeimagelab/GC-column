import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/BrandMark";
import { ColumnHeader } from "@/components/ColumnHeader";
import { FloatingQuickMenu } from "@/components/FloatingQuickMenu";
import { FooterPolicyLinks } from "@/components/FooterPolicyLinks";
import { getImage, getText, type SiteContent } from "@/content/site-content-types";
import { getColumnCategorySlugs } from "@/lib/columnsRepo";
import { getActivePromotions } from "@/lib/promotionsRepo";
import { getClinicAddress } from "@/lib/site-info";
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
  const social = [["youtube", "유튜브"], ["instagram", "인스타그램"], ["blog", "블로그"]]
    .map(([key, title]) => ({ title, url: getText(content, `clinic.sameAs.${key}`).trim() }))
    .filter(({ url }) => url);
  return <div className={`pageFrame ${styles.page} ${sticky ? styles.withSticky : ""}`}>
    <ColumnHeader content={content} page="promotion" bookingUrl={bookingUrl} lightOnScroll={lightOnScroll} promotionOpen={promotionOpen} columnCategories={columnCategories} />
    <main>{children}</main>
    <footer className={styles.footer}>
      <div>
        <Link href="/" className={styles.brand}><BrandMark image={getImage(content, "common.header.logo")} name={getText(content, "common.brand.name")} footer /></Link>
        <p>{getClinicAddress(content)} · 대표원장 {getText(content, "doctor.name")} · {getText(content, "common.clinic.phone")}</p>
        <FooterPolicyLinks content={content} />
        <p className={styles.footerNotice}>{treatmentNotice} © {getText(content, "common.brand.name")}</p>
      </div>
      <nav aria-label="푸터 메뉴">
        {social.length ? <div>{social.map(({ title, url }) => <a key={title} href={url} target="_blank" rel="noopener noreferrer">{title}</a>)}</div> : null}
        <Link href="/column">원장 칼럼</Link>
      </nav>
    </footer>
    {sticky}
    <FloatingQuickMenu content={content} hideMobile={Boolean(sticky)} promotionOpen={promotionOpen} />
  </div>;
}
