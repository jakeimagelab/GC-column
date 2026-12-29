import Link from "next/link";
import type { CSSProperties } from "react";
import type { TreatmentSwitcherItem } from "./TreatmentSwitcher";
import styles from "./TreatmentSwitcher.module.css";

// Phones and tablets: the other treatments of the category as one row of buttons
// above the consultation band (docs/mockups/treatments/19-treatment-switcher.html, .swM).
export function TreatmentMoreRow({ items, current, name, nameEn }: { items: readonly TreatmentSwitcherItem[]; current: string; name: string; nameEn: string }) {
  const others = items.filter((item) => item.slug !== current);
  if (!others.length) return null;
  return (
    <section className={styles.more} aria-labelledby="more-treatments-title">
      <p>{nameEn}</p>
      <h2 id="more-treatments-title">다른 {name} 보기</h2>
      <div>{others.map((item) => <Link key={item.slug} href={item.href} style={{ "--c": item.color } as CSSProperties}>{item.label}</Link>)}</div>
    </section>
  );
}
