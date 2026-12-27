import type { ReactNode } from "react";
import { columnMyeongjo } from "@/app/fonts";
import { getText, textEditProps, type SiteContent } from "@/content/site-content-types";
import { getConsultHours } from "@/lib/site-info";
import { EditableRichText } from "./EditableRichText";
import { MotionGroup } from "./motion/MotionGroup";
import styles from "./ConsultBand.module.css";

// The consultation band above the footer (docs/mockups/review/01-site-review.html, tab 3).
// titleId: an editable two-line title. title: fixed copy for pages without one.
// serif: the column pages. reveal: fades in on scroll (homepage).
// motionClassName: the column main page's own scroll motion.
type ConsultBandProps = {
  content: SiteContent;
  serif?: boolean;
  reveal?: boolean;
  motionClassName?: string;
} & ({ titleId: string; title?: never } | { title: ReactNode; titleId?: never });

export function ConsultBand({ content, title, titleId, serif = false, reveal = false, motionClassName }: ConsultBandProps) {
  const phone = getText(content, "common.clinic.phone");
  const phoneHref = `tel:${phone.replace(/[^0-9+]/g, "")}`;
  const kakaoUrl = getText(content, "common.quick.kakaoUrl").trim();
  const kakaoId = serif ? "column.consult.kakao" : "home.consult.kakao";
  const hours = getConsultHours(content);
  const className = `${styles.band} ${serif ? `${styles.serif} ${columnMyeongjo.variable}` : ""} ${motionClassName ?? ""}`;
  const separator = <i aria-hidden="true">·</i>;

  const body = <>
    <div className={styles.copy} data-motion-item={reveal ? "" : undefined}>
      <h2>{titleId ? <EditableRichText id={titleId} value={getText(content, titleId)} /> : title}</h2>
      <p>
        <span className={styles.subway} {...textEditProps("home.location.subway")}>{getText(content, "home.location.subway")}</span>
        <span className={styles.between}>{separator}</span>
        <span className={styles.hours}>
          {"text" in hours ? hours.text : <>
            <span><span {...textEditProps("home.consult.weekdayLabel")}>{getText(content, "home.consult.weekdayLabel")}</span> {hours.weekday}</span>
            <span>{separator}<span {...textEditProps("home.consult.saturdayLabel")}>{getText(content, "home.consult.saturdayLabel")}</span> {hours.saturday}</span>
          </>}
        </span>
      </p>
    </div>
    <div className={styles.actions} data-motion-item={reveal ? "" : undefined}>
      {kakaoUrl ? <a className={styles.kakao} href={kakaoUrl} target="_blank" rel="noopener noreferrer" data-contact-type="kakao"><span {...textEditProps(kakaoId)}>{getText(content, kakaoId)}</span></a> : null}
      <a href={phoneHref} data-contact-type="phone"><span {...textEditProps("common.clinic.phone")}>{phone}</span></a>
    </div>
  </>;

  return reveal
    ? <MotionGroup as="section" className={className} label="상담 안내">{body}</MotionGroup>
    : <section className={className} aria-label="상담 안내" data-column-section-motion={motionClassName ? "consult" : undefined}>{body}</section>;
}
