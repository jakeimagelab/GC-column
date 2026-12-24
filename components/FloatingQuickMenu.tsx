import Link from "next/link";
import { ClinicOpenStatus } from "./ClinicOpenStatus";
import { getText, textEditProps, type SiteContent } from "@/content/site-content-types";
import styles from "./FloatingQuickMenu.module.css";

// promotionOpen: at least one event is live; otherwise "프로모션" shows as plain text.
type FloatingQuickMenuProps = { compact?: boolean; content: SiteContent; hideMobile?: boolean; homeIntro?: boolean; article?: boolean; promotionOpen?: boolean };

const socialItems = [
  {
    key: "youtube",
    label: "유튜브",
    icon: <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" fill="#E62117" /><path d="M10 9l5 3-5 3z" fill="#FFFFFF" /></svg>,
  },
  {
    key: "instagram",
    label: "인스타그램",
    icon: <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="#C13584" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="#C13584" stroke="none" /></svg>,
  },
  {
    key: "blog",
    label: "블로그",
    icon: <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3 5h18v11H9l-4 3v-3H3z" fill="#03C75A" /><text x="12" y="13.6" textAnchor="middle" fontFamily="Montserrat,sans-serif" fontSize="6.6" fontWeight="700" fill="#FFFFFF">blog</text></svg>,
  },
] as const;

export function FloatingQuickMenu({ content, compact = false, hideMobile = false, homeIntro = false, article = false, promotionOpen = false }: FloatingQuickMenuProps) {
  const phone = getText(content, "common.clinic.phone").replace(/[^0-9+]/g, "");
  const phoneHref = phone ? `tel:${phone}` : "";
  const kakaoUrl = getText(content, "common.quick.kakaoUrl").trim();
  const reserveUrl = getText(content, "common.quick.reserveUrl").trim();
  const lastLabel = compact ? "common.quick.homepage" : "common.quick.column";
  const social = socialItems.map((item) => ({
    ...item,
    href: getText(content, `clinic.sameAs.${item.key}`).trim(),
  })).filter((item) => item.href);

  return (
    <>
      <nav className={`${styles.menu} ${homeIntro ? styles.homeIntro : ""} ${article ? styles.articleMenu : ""}`} aria-label="빠른 상담 메뉴" data-column-quick-menu={article ? "" : undefined}>
        {reserveUrl ? (
          <a className={styles.reservation} href={reserveUrl} target="_blank" rel="noopener noreferrer" data-contact-type="reservation">
            네이버 예약
            <ClinicOpenStatus content={content} className={styles.reservationStatus} openLabel="진료 중" />
          </a>
        ) : null}
        {phoneHref ? <a href={phoneHref} data-contact-type="phone">전화</a> : null}
        {kakaoUrl ? <a href={kakaoUrl} target="_blank" rel="noopener noreferrer" data-contact-type="kakao">카톡상담</a> : null}
        <Link href="/#location" {...textEditProps("common.quick.location")}>{getText(content, "common.quick.location")}</Link>
        {promotionOpen ? <Link href="/promotion" className={styles.promotion}>프로모션</Link> : <span className={styles.disabled}>프로모션</span>}
        <Link href={compact ? "/" : "/column"} {...textEditProps(lastLabel)}>{getText(content, lastLabel)}</Link>
        {social.length ? (
          <div className={styles.social}>
            {social.map(({ key, label, icon, href }) => (
              <a key={key} href={href} target="_blank" rel="noopener noreferrer" aria-label={`글로리의원 ${label}`}>
                {icon}<span>{label}</span>
              </a>
            ))}
          </div>
        ) : null}
      </nav>

      {!hideMobile && (phoneHref || kakaoUrl || reserveUrl) ? (
        <nav className={`${styles.mobileBar} ${homeIntro ? styles.homeIntro : ""}`} aria-label="모바일 빠른 상담" data-mobile-bottom-bar="tablet">
          {phoneHref ? <a href={phoneHref} data-contact-type="phone"><ClinicOpenStatus content={content} /><b {...textEditProps("common.quick.phone")}>{getText(content, "common.quick.phone")}</b></a> : null}
          {kakaoUrl ? <a href={kakaoUrl} target="_blank" rel="noopener noreferrer" data-contact-type="kakao"><b {...textEditProps("common.quick.kakao")}>{getText(content, "common.quick.kakao")}</b></a> : null}
          {reserveUrl ? <a href={reserveUrl} target="_blank" rel="noopener noreferrer" data-contact-type="reservation"><b>네이버 예약</b></a> : null}
        </nav>
      ) : null}
    </>
  );
}
