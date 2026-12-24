import Image from "next/image";
import { montserratMedium } from "@/app/fonts";
import Link from "next/link";
import { Fragment, type CSSProperties } from "react";
import type { TreatmentHeroVisual } from "@/content/treatments/heroes";
import type { TreatmentHeroData } from "@/content/treatments/types";
import styles from "./TreatmentHero.module.css";

type TreatmentHeroProps = {
  visual: TreatmentHeroVisual;
  categoryName: string;
  categoryPath: string;
  kakaoUrl: string;
  // Full pages only, shown under the same conditions as before.
  reviewer?: { name: string; date: string };
  chips?: TreatmentHeroData["chips"];
};

// Desktop device height in the mockup (596px of visible device). The photos
// carry a few transparent pixels around the device, so the box is a bit taller.
const DEVICE_HEIGHT = 601;
const MOBILE_DEVICE_HEIGHT = 375;
const BACKGROUND_RATIO = 1672 / 941;

function delay(value: string) {
  return { "--hero-delay": value } as CSSProperties;
}

export function TreatmentHero({ visual, categoryName, categoryPath, kakaoUrl, reviewer, chips = [] }: TreatmentHeroProps) {
  const label = visual.title.map((part) => part.text).join("");
  const ratio = visual.image.width / visual.image.height;
  const deviceSizes = `(max-width: 760px) ${Math.ceil(MOBILE_DEVICE_HEIGHT * ratio)}px, (max-width: 1023px) ${Math.ceil(DEVICE_HEIGHT * ratio / 10.24)}vw, ${Math.ceil(DEVICE_HEIGHT * ratio)}px`;
  const backgroundSizes = `(max-width: 760px) ${Math.ceil(540 * BACKGROUND_RATIO)}px, (max-width: 1023px) ${Math.ceil(816 * BACKGROUND_RATIO / 10.24)}vw, (max-width: ${Math.ceil(816 * BACKGROUND_RATIO)}px) ${Math.ceil(816 * BACKGROUND_RATIO)}px, 100vw`;

  return (
    <section
      className={`${styles.hero} ${visual.tone === "dark" ? styles.dark : ""}`}
      style={{ backgroundColor: visual.backgroundColor, "--hero-bg-mobile-position": visual.mobileBackgroundPosition } as CSSProperties}
    >
      <div className={styles.background} aria-hidden="true">
        <Image src={visual.background} alt="" fill sizes={backgroundSizes} preload />
      </div>

      <div className={styles.inner}>
        <div className={styles.copy}>
          <nav className={styles.breadcrumb} aria-label="현재 위치" data-hero-item style={delay(".04s")}>
            <Link href="/">홈</Link><span aria-hidden="true">›</span><Link href={categoryPath}>{categoryName}</Link><span aria-hidden="true">›</span><strong aria-current="page">{label}</strong>
          </nav>
          <p className={`${styles.eyebrow} ${montserratMedium.className}`} data-hero-item style={delay(".16s")}>{visual.eyebrow}</p>
          <h1 data-hero-item style={delay(".28s")}>
            {visual.title.map((part, index) => part.bold ? <b key={index}>{part.text}</b> : <Fragment key={index}>{part.text}</Fragment>)}
          </h1>
          <p className={styles.lines} data-hero-item style={delay(".4s")}>
            {visual.lines.map((line) => <span key={line}>{line}</span>)}
          </p>
          {reviewer ? <p className={styles.reviewDate}>{reviewer.name} 감수 · <time dateTime={reviewer.date}>{reviewer.date.replaceAll("-", ". ")}.</time></p> : null}
          {chips.length ? <div className={styles.chips} data-hero-item style={delay(".52s")}>
            {chips.map((chip) => <span key={chip.label}><b>{chip.label}</b>{chip.needsReview ? <i>[원장 확인]</i> : <i>{chip.value}</i>}</span>)}
          </div> : null}
          <div className={styles.actions} data-hero-item style={delay(".64s")}>
            <Link href="/consultation">내원 전 가이드</Link>
            <a href={kakaoUrl} target="_blank" rel="noreferrer">카카오톡 상담</a>
          </div>
        </div>

        <div className={styles.visual}>
          <Image src={visual.image.src} alt={visual.image.alt} width={visual.image.width} height={visual.image.height} sizes={deviceSizes} preload />
        </div>
      </div>
    </section>
  );
}
