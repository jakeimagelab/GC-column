import type { Metadata } from "next";
import { PromotionCard } from "@/components/PromotionCard";
import { getText } from "@/content/site-content-types";
import { readPublicSiteContent } from "@/lib/contentStore";
import { getActivePromotions } from "@/lib/promotionsRepo";
import { buildPublicMetadata } from "@/lib/seoSettings";
import { PromotionFrame, treatmentNotice } from "./PromotionFrame";
import styles from "./promotion.module.css";

export const dynamic = "force-dynamic";

const description = "이벤트를 눌러 시술 구성과 가격을 확인하세요.";
const bookingDescription = "이벤트를 눌러 시술 구성과 가격을 확인하고, 네이버 예약으로 바로 예약하세요.";

export async function generateMetadata(): Promise<Metadata> {
  return buildPublicMetadata(await readPublicSiteContent(), { title: "진행 중인 이벤트", description, pathname: "/promotion" });
}

export default async function PromotionsPage() {
  const [content, promotions] = await Promise.all([readPublicSiteContent(), getActivePromotions()]);
  const hasBooking = getText(content, "common.quick.reserveUrl").trim() || promotions.some((event) => event.booking_url);
  return <PromotionFrame content={content}>
    <section className={`${styles.wrap} ${styles.intro}`}>
      <div>
        <span className={styles.eyebrow}>Promotion</span>
        <h1>진행 중인 이벤트</h1>
        <p>{hasBooking ? bookingDescription : description}</p>
      </div>
      <p className={styles.count}>진행 중 <b>{promotions.length}</b>건 · 종료된 이벤트는 자동으로 내려갑니다</p>
    </section>
    <section className={`${styles.wrap} ${styles.list}`} aria-label="이벤트 목록">
      {promotions.length ? <div className={styles.grid}>{promotions.map((promotion) => <PromotionCard key={promotion.id} promotion={promotion} />)}</div>
        : <p className={styles.empty}>진행 중인 이벤트가 없습니다</p>}
      <p className={styles.listNotice}>{treatmentNotice}</p>
    </section>
  </PromotionFrame>;
}
