import Link from "next/link";
import { getImage, getText, textEditProps, type SiteContent } from "@/content/site-content-types";
import { getDisplayedHours } from "@/lib/site-info";
import { BrandMark } from "./BrandMark";
import { FooterHomeLink } from "./FooterHomeLink";
import { FooterPolicyLinks } from "./FooterPolicyLinks";
import styles from "./SiteFooter.module.css";

const socialLinks = [["youtube", "유튜브"], ["instagram", "인스타그램"], ["blog", "블로그"]] as const;

// One footer for every public page (docs/mockups/review/01-site-review.html, tab 3).
// legal: the column article's medical note, shown in place of the general notice.
// feeds: RSS and sitemap links (homepage).
export function SiteFooter({ content, legal = false, feeds = false }: { content: SiteContent; legal?: boolean; feeds?: boolean }) {
  const phone = getText(content, "common.clinic.phone");
  const businessNumber = getText(content, "common.clinic.businessNumber").trim();
  const separator = <i aria-hidden="true">·</i>;
  // The copyright always starts its own line on phones.
  const notice = legal ? getText(content, "column.detail.legal") : getText(content, "home.footer.notice");
  // On phones a general notice breaks after its comma.
  const [noticeText, copyright = getText(content, "common.brand.name")] = notice.split(/\s*©\s*/);

  return (
    <footer className={styles.footer}>
      <div>
        <FooterHomeLink className={styles.logo}><BrandMark image={getImage(content, "common.header.logo")} name={getText(content, "common.brand.name")} footer /></FooterHomeLink>
        <p>
          <span className={styles.line} {...textEditProps("common.clinic.address")}>{getText(content, "common.clinic.address")}</span>
          <span className={styles.between}>{separator}</span>
          <span className={styles.line}>
            <span className={styles.keep}>{getText(content, "doctor.jobTitle")} {getText(content, "doctor.name")}</span>
            {separator}
            <a className={styles.keep} href={`tel:${phone.replace(/[^0-9+]/g, "")}`} data-contact-type="phone" {...textEditProps("common.clinic.phone")}>{phone}</a>
          </span>
        </p>
        <p {...textEditProps("home.location.hours")}>{getDisplayedHours(content).split(" · ").map((part, index) => <span className={styles.line} key={part}>{index ? <span className={styles.between}>{separator}</span> : null}<span className={styles.part}>{part}</span></span>)}</p>
        {businessNumber ? <p>사업자등록번호 <span {...textEditProps("common.clinic.businessNumber")}>{businessNumber}</span></p> : null}
        <FooterPolicyLinks content={content} className={styles.policy} />
        <p className={styles.notice}>
          {legal
            ? <><span {...textEditProps("column.detail.legal")}>{noticeText}</span>{" "}<span className={styles.line}>© {copyright}</span></>
            : <span {...textEditProps("home.footer.notice")}>{noticeText.split(/,\s+/).map((part, index, parts) => <span key={part}><span className={styles.line}>{part}{index < parts.length - 1 ? "," : ""}</span>{" "}</span>)}<span className={styles.line}>© {copyright}</span></span>}
        </p>
      </div>
      <nav aria-label="푸터 메뉴">
        <div>
          <Link href="/column">원장 칼럼</Link>
          {socialLinks.map(([key, label]) => {
            const href = getText(content, `clinic.sameAs.${key}`).trim();
            return href ? <a key={key} href={href} target="_blank" rel="noopener noreferrer">{label}</a> : null;
          })}
        </div>
        {feeds ? <div><a href="/rss.xml">RSS</a><a href="/sitemap.xml">사이트맵</a></div> : null}
      </nav>
    </footer>
  );
}
