import { getText, type SiteContent } from "@/content/site-content-types";
import { ButtonLink } from "./ButtonLink";
import styles from "./ColumnHomeLink.module.css";

export function ColumnHomeLink({ content, overlay = false }: { content: SiteContent; overlay?: boolean }) {
  return (
    <div className={`${styles.row} ${overlay ? styles.overlay : ""}`}>
      <ButtonLink href="/" variant={overlay ? "lightOutline" : "outline"} className={styles.link}>
        {getText(content, "common.header.homepage")}
      </ButtonLink>
    </div>
  );
}
