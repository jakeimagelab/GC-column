import { FooterPolicyLinks } from "@/components/FooterPolicyLinks";
import { getText, type SiteContent } from "@/content/site-content-types";
import { getDisplayedHours } from "@/lib/site-info";
import styles from "./TreatmentDetailTemplate.module.css";

// The treatment pages' footer, shared by full and hero-only pages.
export function TreatmentFooter({ content, doctor }: { content: SiteContent; doctor: { title: string; name: string } }) {
  const phone = getText(content, "common.clinic.phone");
  const address = getText(content, "common.clinic.address");
  const businessNumber = getText(content, "common.clinic.businessNumber");
  const footerNotice = getText(content, "home.footer.notice");
  const hours = getDisplayedHours(content);
  return (
    <footer className={styles.footer}><div className={styles.footerInner}><div><b>G 글로리의원</b><p>{address} · {doctor.title} {doctor.name} · {phone}</p><p>{hours}</p>{businessNumber ? <p>사업자등록번호 {businessNumber}</p> : null}<p>{footerNotice}</p></div><FooterPolicyLinks content={content} /></div></footer>
  );
}
