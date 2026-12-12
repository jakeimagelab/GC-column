import Link from "next/link";
import { promotionBackgrounds, promotionPeriod, type Promotion } from "@/lib/promotions";
import styles from "@/app/promotion/promotion.module.css";

type Artwork = Pick<Promotion, "title" | "thumb_image" | "thumb_mode" | "thumb_overlay" | "thumb_bg" | "thumb_size" | "thumb_x" | "thumb_y">;
type Card = Artwork & Pick<Promotion, "slug" | "category" | "summary" | "starts_at" | "ends_at">;

const cssUrl = (src: string) => `url(${JSON.stringify(src)})`;

export function PromotionArtwork({ promotion, className = "" }: { promotion: Artwork; className?: string }) {
  const item = promotion;
  const equipment = item.thumb_mode === "equipment";
  const preset = promotionBackgrounds[item.thumb_bg] ?? promotionBackgrounds.white;
  const background = equipment
    ? `${item.thumb_image ? `${cssUrl(item.thumb_image)} calc(50% + ${item.thumb_x}px) calc(100% - ${item.thumb_y}px) / auto ${item.thumb_size}% no-repeat, ` : ""}${cssUrl(preset.src)} center / cover`
    : item.thumb_image ? `${cssUrl(item.thumb_image)} center / cover` : undefined;

  return <div className={`${styles.artwork} ${className}`} aria-hidden="true">
    <div className={styles.artworkBackground} style={{ background }} />
    {!equipment && item.thumb_overlay !== false && item.title ? <div className={styles.photoOverlay}>
      <div><span className={styles.eyebrow}>Glory Promotion</span><b>{item.title}</b></div>
    </div> : null}
  </div>;
}

export function PromotionCard({ promotion, linked = true }: { promotion: Card; linked?: boolean }) {
  const { end } = promotionPeriod(promotion);
  const body = <>
    <PromotionArtwork promotion={promotion} />
    <div className={styles.cardCopy}>
      {promotion.category || end ? <div className={styles.tags}>
        {promotion.category ? <span className={styles.tag}>{promotion.category}</span> : null}
        {end ? <span>~ {end}</span> : null}
      </div> : null}
      <b>{promotion.title}</b>
      {promotion.summary ? <small>{promotion.summary}</small> : null}
    </div>
  </>;
  return linked ? <Link className={styles.card} href={`/promotion/${promotion.slug}`}>{body}</Link>
    : <div className={styles.card}>{body}</div>;
}
