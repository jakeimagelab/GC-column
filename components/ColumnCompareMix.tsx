import { Fragment, type CSSProperties } from "react";
import Image from "next/image";
import type { ColumnTwoCol } from "@/content/types";
import type { SiteContent } from "@/content/site-content-types";
import { CompareBodyText } from "@/components/motion/HighlightedText";
import { resolveCompareMix, type CompareMix } from "@/lib/columnCompareMix";
import { withoutReviewMarkers } from "@/lib/columnTextLayout";
import styles from "@/app/column/[slug]/page.module.css";

// Device row between a compare card's title and text: brand-colour circle,
// the home equipment photo and the short name. Decorative only, so screen
// readers skip it (the card text already names the treatments). A grid keeps
// the "+" / "또는" centred on the circles while the circles shrink together
// on narrow cards.
export function ColumnCompareMix({ mix }: { mix: CompareMix | null }) {
  if (!mix) return null;
  const columns = mix.devices.map(() => "minmax(0, var(--mix-size))").join(" auto ");
  return (
    <div className={styles.twoColMix} style={{ gridTemplateColumns: columns }} aria-hidden="true">
      {mix.devices.map((device, index) => (
        <Fragment key={device.slug}>
          {index ? <b className={mix.joins[index - 1] === "또는" ? styles.twoColMixOr : undefined} style={{ gridColumn: index * 2, gridRow: 1 }}>{mix.joins[index - 1]}</b> : null}
          <span className={styles.twoColMixDevice} style={{ "--device-color": device.color, gridColumn: index * 2 + 1, gridRow: 1 } as CSSProperties}>
            <Image src={device.src} alt="" width={230} height={430} sizes="60px" />
          </span>
          <span className={styles.twoColMixName} style={{ gridColumn: index * 2 + 1, gridRow: 2 }}>{device.name}</span>
        </Fragment>
      ))}
    </div>
  );
}

// The compare box on the public page: white card and beige card under a dark
// top line, device row (when the text names one of the two wordings), and the
// text in its stored lines. Review markers stay hidden off the review screen.
export function ColumnCompareCards({ items, content, showReview, keys }: {
  items: ColumnTwoCol["items"]; content: SiteContent; showReview: boolean; keys: string[];
}) {
  return (
    <div className={styles.twoCol}>
      {items.map((item, index) => (
        <article key={index}>
          <span>{item.eyebrow}</span>
          <h3>{item.title}</h3>
          <ColumnCompareMix mix={resolveCompareMix(item.body, content)} />
          <p><CompareBodyText value={showReview ? item.body : withoutReviewMarkers(item.body)} showReview={showReview} reader boldKeys={keys} /></p>
        </article>
      ))}
    </div>
  );
}
