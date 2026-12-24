import Image from "next/image";
import type { ImageContentEntry } from "@/content/site-content-types";
import { desktopTransform, getImagePlacementMeta, mobileTransform } from "@/lib/imagePlacement";
import styles from "./BrandMark.module.css";

const officialLogo = "/brand/glory-logo-korean-beige.png";
const officialBlackLogo = "/brand/glory-logo-korean-black.png";

type BrandMarkProps = {
  image: ImageContentEntry;
  name: string;
  nameEn?: string;
  compact?: boolean;
  plain?: boolean;
  footer?: boolean;
  onLightBackground?: boolean;
  // A solid-colour copy of the logo, hidden until a parent shows [data-logo-tint].
  tint?: string;
};

export function BrandMonogram({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 54 54" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1" fontFamily="Georgia, 'Times New Roman', serif" fontSize="52" fontWeight="400">
        <text x="2" y="45">G</text>
        <text x="0" y="47" opacity=".52">G</text>
        <text x="3" y="44" opacity=".3">G</text>
      </g>
    </svg>
  );
}

export function BrandMark({ image, name, compact = false, plain = false, footer = false, onLightBackground = false, tint }: BrandMarkProps) {
  const desktop = desktopTransform(image);
  const mobile = mobileTransform(image);
  const placement = getImagePlacementMeta("common.header.logo", image.label);
  const configuredLogo = image.src || officialLogo;
  const source = onLightBackground && configuredLogo === officialLogo ? officialBlackLogo : configuredLogo;
  return (
    <span
      className={`${styles.mark} ${compact ? styles.compact : ""} ${plain ? styles.plainMark : ""} ${footer ? styles.footerMark : ""}`}
      data-edit-id="common.header.logo"
      data-edit-type="image"
      data-placement-page={placement.page}
      data-placement-section={placement.section}
      data-placement-name={placement.slotName}
      data-placement-display={placement.displayName}
      style={{
        "--image-scale": desktop.zoom / 100,
        "--image-focus-x": `${desktop.x}%`,
        "--image-focus-y": `${desktop.y}%`,
        "--image-mobile-scale": mobile.zoom / 100,
        "--image-mobile-focus-x": `${mobile.x}%`,
        "--image-mobile-focus-y": `${mobile.y}%`,
      } as React.CSSProperties}
    >
      <Image className={styles.image} src={source} alt={image.alt || name} fill sizes={footer ? "128px" : "150px"}
        data-official-logo={source === officialLogo ? "" : undefined} unoptimized />
      {tint ? <span className={styles.tint} data-logo-tint="" aria-hidden="true"
        style={{ backgroundColor: tint, WebkitMaskImage: `url(${configuredLogo})`, maskImage: `url(${configuredLogo})` }} /> : null}
    </span>
  );
}
