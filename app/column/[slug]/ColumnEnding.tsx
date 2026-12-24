import { Fragment, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Column } from "@/content/types";
import type { SiteContent } from "@/content/site-content-types";
import type { RelatedColumn } from "@/lib/column-display";
import { getImage, getText, textEditProps } from "@/content/site-content-types";
import { SITE_URL } from "@/content/site";
import { getCategory, treatmentPageHref, treatmentShortNames } from "@/content/treatments";
import type { Treatment } from "@/content/types";
import { getColumnCardCover } from "@/lib/column-cover";
import { columnShareImage } from "@/lib/seo";
import { doctorExperienceYears } from "@/lib/clinicProfile";
import { ImageSlot } from "@/components/ImageSlot";
import { QuestionForm } from "@/components/QuestionForm";
import { ShareButtons } from "@/components/ShareButtons";
import { TitleLines } from "./TitleLines";
import styles from "./page.module.css";

// "이 글에서 다룬 시술": short names on brand-coloured chips.
const RELATED_CHIP_LIGHT_TEXT = new Set(["thermage-flx"]);

function relatedChipStyle(treatment: Treatment) {
  if (!treatment.brandColor) return undefined;
  return { "--chip-bg": treatment.brandColor, ...(RELATED_CHIP_LIGHT_TEXT.has(treatment.slug) ? { "--chip-ink": "#fff" } : {}) } as CSSProperties;
}

// The column ending (docs/mockups/column/11-column-ending.html), shared by
// the public page and the editor, which shows it read-only.
export function ColumnEnding({ column, content, relatedColumns, relatedTreatments, pageUrl }: {
  column: Column; content: SiteContent; relatedColumns: RelatedColumn[]; relatedTreatments: Treatment[]; pageUrl: string;
}) {
  const years = doctorExperienceYears(content);
  // "글로리의원 대표원장" is already the author box title, so the career line
  // shows only school and former clinics.
  const careerItems = getText(content, "column.detail.author.career").split("·").map((item) => item.trim()).filter((item) => item && !item.includes("대표원장"));
  const careerSchools = careerItems.filter((item) => !item.startsWith("前"));
  const careerFormer = careerItems.filter((item) => item.startsWith("前"));
  const careerFormerPairs = careerFormer.flatMap((item, index) => index % 2 ? [] : [careerFormer.slice(index, index + 2)]);

  const relatedConsultText = getText(content, "column.detail.related.consult");
  const relatedConsultBreak = relatedConsultText.indexOf("대표원장이");
  const relatedConsultLead = relatedConsultBreak >= 0 ? relatedConsultText.slice(0, relatedConsultBreak).trim() : relatedConsultText;
  const relatedConsultRest = relatedConsultBreak >= 0 ? relatedConsultText.slice(relatedConsultBreak).trim() : "";
  return <>
        {/* Ending: author + question side by side (stacked on narrow screens),
            read next, share, then the treatments in this article + consult. */}
        <section className={`${styles.lowerWrap} ${styles.authorAsk}`} data-column-block="author">
          <div className={styles.authorBlock}>
            <ImageSlot className={styles.authorPhoto} label="" alt={getImage(content, "home.doctor.photo").alt} image={getImage(content, "home.doctor.photo")} sizes="96px" />
            <div className={styles.authorText}>
              <div className={styles.authorNameRow}>
                <div className={styles.authorHeading}>
                  <span {...textEditProps("column.detail.author.eyebrow")}>{getText(content, "column.detail.author.eyebrow")}</span>
                  <h2 {...textEditProps("column.detail.author.title")}>{getText(content, "column.detail.author.title")}</h2>
                </div>
                <Link className={`${styles.moreLink} ${styles.profileLink}`} href="/doctor/lee-ho" {...textEditProps("column.detail.author.action")}>{getText(content, "column.detail.author.action")}</Link>
              </div>
              <p className={styles.authorIntro}>
                <span className={styles.introLine}>언주역 피부과 글로리의원</span>
                <span className={styles.introLine}><span className={styles.introPart}>대표원장이 직접 책임지고</span> <span className={styles.introPart}>1:1 상담과 시술을 진행합니다.</span></span>
              </p>
              <p className={styles.authorCareer} {...textEditProps("column.detail.author.career")}>
                <span className={styles.careerLine}>
                  <span className={styles.careerItem}>피부미용진료 {years}년 경력</span>
                  {careerSchools.map((item) => <Fragment key={item}><span className={styles.careerSep}> · </span><span className={styles.careerItem}>{item}</span></Fragment>)}
                </span>
                {careerFormer.length ? (
                  <span className={styles.careerLine}>
                    {/* Two former clinics per line on mobile; one line on PC. */}
                    {careerFormerPairs.map((pair, pairIndex) => (
                      <Fragment key={pairIndex}>
                        {pairIndex ? <span className={styles.careerSep}>{"\u00a0· "}</span> : null}
                        <span className={styles.careerPair}>{pair.map((item, index) => <Fragment key={item}>{index ? " " : null}<span className={styles.careerItem}>{item}{index < pair.length - 1 ? "\u00a0·" : null}</span></Fragment>)}</span>
                      </Fragment>
                    ))}
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          <div className={styles.askBox} id="ask-doctor">
            <h3><span>읽고도 궁금한 점이</span><span>남으셨나요?</span></h3>
            <p {...textEditProps("home.latest.ctaLine2")}>{getText(content, "home.latest.ctaLine2")}</p>
            <details className={styles.askDetails} id="ask-doctor-mobile">
              <summary className={styles.askButton} {...textEditProps("home.latest.ctaButton")}>{getText(content, "home.latest.ctaButton")}</summary>
              <QuestionForm content={content} columnSlug={column.slug} idSuffix="article" headingTag="p" />
            </details>
          </div>
        </section>
  
        {relatedColumns.length ? (
          <section className={`${styles.lowerWrap} ${styles.readNext}`} aria-labelledby="read-next-title" data-column-block="related">
            <header className={styles.lowerHeading}>
              <div><span>READ NEXT</span><h2 id="read-next-title">함께 읽으면 좋은 글</h2></div>
              <Link className={`${styles.moreLink} ${styles.wideOnlyLink}`} href="/column">칼럼 전체 보기 →</Link>
            </header>
            <div className={styles.readNextGrid}>
              {relatedColumns.map((item) => (
                <Link href={`/column/${item.slug}`} key={item.slug}>
                  <span className={styles.readNextImage}><Image src={getColumnCardCover(item)} alt="" fill sizes="(max-width: 760px) 112px, (max-width: 1240px) 30vw, 328px" /></span>
                  <span className={styles.readNextText}>
                    <span>{getCategory(item.categorySlug)?.name}</span>
                    <b><TitleLines text={item.title} /></b>
                    <small>{item.readMinutes}분 읽기</small>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
  
        <div className={`${styles.lowerWrap} ${styles.shareRow}`}>
          <details className={styles.shareDisclosure} id="share-actions">
            <summary>공유·저장</summary>
            <ShareButtons content={content} title={column.title} summary={column.summary} url={pageUrl} image={new URL(columnShareImage(column) || `${pageUrl}/opengraph-image`, SITE_URL).href} kakaoKey={process.env.NEXT_PUBLIC_KAKAO_JS_KEY ?? ""} />
          </details>
          <Link className={`${styles.moreLink} ${relatedColumns.length ? styles.narrowOnlyLink : ""}`} href="/column">칼럼 전체 보기 →</Link>
        </div>
  
        <section className={styles.relatedBand}>
          <div className={`${styles.lowerWrap} ${styles.relatedInner}`}>
            <div>
              <span {...textEditProps("column.detail.related.eyebrow")}>{getText(content, "column.detail.related.eyebrow")}</span>
              <h2 {...textEditProps("column.detail.related.title")}>{getText(content, "column.detail.related.title")}</h2>
              <div className={styles.relatedChips}>{relatedTreatments.map((treatment) => {
                const href = treatmentPageHref(treatment.slug);
                const label = treatmentShortNames[treatment.slug] ?? treatment.name;
                return href
                  ? <Link href={href} key={treatment.slug} style={relatedChipStyle(treatment)}>{label}</Link>
                  : <span key={treatment.slug} style={relatedChipStyle(treatment)}>{label}</span>;
              })}</div>
            </div>
            <div className={styles.relatedConsult}>
              <p {...textEditProps("column.detail.related.consult")}><span>{relatedConsultLead}</span>{relatedConsultRest ? <>{" "}<span>{relatedConsultRest}</span></> : null}</p>
              <div className={styles.relatedActions}><a href={"https://pf.kakao.com/_xkRRPG"} target="_blank" rel="noopener noreferrer">{getText(content, "column.consult.kakao")}</a><a href="tel:0269587525"><small className={styles.telLabel}>전화 상담</small>02-6958-7525</a></div>
            </div>
          </div>
        </section>
  
  </>;
}
