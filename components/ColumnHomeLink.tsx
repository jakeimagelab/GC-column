import { getText, type SiteContent } from "@/content/site-content-types";
import Link from "next/link";
import { ButtonLink } from "./ButtonLink";
import styles from "./ColumnHomeLink.module.css";

export function ColumnHomeLink({ content, overlay = false }: { content: SiteContent; overlay?: boolean }) {
  const variant = overlay ? "lightOutline" : "outline";
  return (
    <div className={`${styles.row} ${overlay ? styles.overlay : ""}`}>
      <Link href="/column" className={styles.wordmark}>
        <span>{getText(content, "column.cover.titleTop")}</span>
        <span>{getText(content, "column.cover.titleBottom")}</span>
      </Link>
      <div className={styles.actions}>
        <ButtonLink href="/column" variant={variant} className={styles.link}>칼럼 목록</ButtonLink>
        <ButtonLink href="/" variant={variant} className={styles.link}>
          {getText(content, "common.header.homepage")}
        </ButtonLink>
      </div>
    </div>
  );
}
