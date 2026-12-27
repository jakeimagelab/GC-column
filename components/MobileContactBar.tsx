import { ClinicOpenStatus } from "./ClinicOpenStatus";
import { getText, textEditProps, type SiteContent } from "@/content/site-content-types";
import styles from "./MobileContactBar.module.css";

// The bottom buttons on phones and tablets: 전화 / 카톡 상담 / 네이버 예약.
// The caller's className places the bar; the look is the same on every page.
// placement "phone": the bar only shows on phones (mobile homepage).
type MobileContactBarProps = { content: SiteContent; className: string; placement: "phone" | "tablet" };

export function MobileContactBar({ content, className, placement }: MobileContactBarProps) {
  const phone = getText(content, "common.clinic.phone").replace(/[^0-9+]/g, "");
  const kakaoUrl = getText(content, "common.quick.kakaoUrl").trim();
  const reserveUrl = getText(content, "common.quick.reserveUrl").trim();
  if (!phone && !kakaoUrl && !reserveUrl) return null;

  return (
    <nav className={`${styles.bar} ${className}`} aria-label="모바일 빠른 상담" data-mobile-bottom-bar={placement}>
      {phone ? <a href={`tel:${phone}`} data-contact-type="phone"><span {...textEditProps("common.quick.phone")}>{getText(content, "common.quick.phone")}</span></a> : null}
      {kakaoUrl ? <a href={kakaoUrl} target="_blank" rel="noopener noreferrer" data-contact-type="kakao"><span {...textEditProps("common.quick.kakao")}>{getText(content, "common.quick.kakao")}</span></a> : null}
      {reserveUrl ? (
        <a className={styles.reservation} href={reserveUrl} target="_blank" rel="noopener noreferrer" data-contact-type="reservation">
          <b>네이버 예약</b>
          <ClinicOpenStatus content={content} className={styles.status} openLabel="진료 중" />
        </a>
      ) : null}
    </nav>
  );
}
