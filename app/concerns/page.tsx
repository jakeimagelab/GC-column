import type { Metadata } from "next";
import { ColumnFooter } from "@/components/ColumnFooter";
import { ColumnHeader } from "@/components/ColumnHeader";
import { ConcernHeroPhoto } from "@/components/concerns/ConcernHeroPhoto";
import { ConcernLayers } from "@/components/concerns/ConcernLayers";
import { MarkedText } from "@/components/concerns/MarkedText";
import styles from "@/components/concerns/concerns.module.css";
import { FloatingQuickMenu } from "@/components/FloatingQuickMenu";
import { JsonLd } from "@/components/JsonLd";
import { concernsPage } from "@/content/concerns";
import { SITE_URL } from "@/content/site";
import { getText } from "@/content/site-content-types";
import { getColumnCategorySlugs } from "@/lib/columnsRepo";
import { readPublicSiteContent } from "@/lib/contentStore";
import { hasLivePromotions } from "@/lib/promotionsRepo";
import { graph } from "@/lib/seo";
import { buildPublicMetadata } from "@/lib/seoSettings";
import { montserratExtraBold } from "../fonts";

const { path, title, description, hero, why, start, care, consult, references } = concernsPage;

export async function generateMetadata(): Promise<Metadata> {
  return buildPublicMetadata(await readPublicSiteContent(), { title, description, pathname: path });
}

function Lines({ lines }: { lines: { text: string; strong?: boolean }[] }) {
  return lines.map(({ text, strong }) => <span className={styles.line} key={text}>{strong ? <b>{text}</b> : text}</span>);
}

function OutlineWord({ children }: { children: string }) {
  // The font's letters are made of overlapping parts: the mask hides the lines inside.
  const maskId = `concerns-outline-${children.toLowerCase()}`;
  const letters = { x: 0, y: ".7585em" };
  return (
    <svg className={`${styles.word} ${montserratExtraBold.className}`} aria-hidden="true" focusable="false">
      <mask id={maskId} maskUnits="userSpaceOnUse" x="-.1em" y="-.2em" width="8em" height="1.3em">
        <rect x="-.1em" y="-.2em" width="8em" height="1.3em" fill="#fff" />
        <text {...letters} fill="#000">{children}</text>
      </mask>
      <text {...letters} className={styles.wordLine} mask={`url(#${maskId})`}>{children}</text>
    </svg>
  );
}

export default async function ConcernsPage() {
  const [content, promotionOpen, columnCategories] = await Promise.all([readPublicSiteContent(), hasLivePromotions(), getColumnCategorySlugs()]);
  const phone = getText(content, "common.clinic.phone");
  const kakaoUrl = getText(content, "common.quick.kakaoUrl").trim();
  const url = `${SITE_URL}${path}`;
  const pageGraph = graph(content, [{ "@type": "WebPage", "@id": `${url}#webpage`, name: title, description, url, inLanguage: "ko-KR", isPartOf: { "@id": `${SITE_URL}/#website` } }]);

  return (
    <main className={`pageFrame ${styles.page}`} data-home-intro data-home-navigation-scope>
      <div className={styles.headerSlot}><ColumnHeader content={content} page="home" homeLink promotionOpen={promotionOpen} columnCategories={columnCategories} /></div>
      <JsonLd value={pageGraph} />

      <div className={styles.body}>
        <section className={styles.hero}>
          <div className={styles.wrap}>
            <div className={styles.heroText}>
              <OutlineWord>{hero.word}</OutlineWord>
              <div className={styles.eyebrow}>{hero.eyebrow}</div>
              <h1><Lines lines={hero.title} /></h1>
              <p><Lines lines={hero.lines.map((text) => ({ text }))} /></p>
            </div>
            <div className={styles.heroPhoto}><ConcernHeroPhoto /></div>
          </div>
        </section>

        <section className={styles.why}>
          <div className={styles.wrap}>
            <div className={styles.eyebrow}>{why.eyebrow}</div>
            <h2><span className={styles.line}>{why.title}</span><span className={styles.line}><MarkedText>{why.marked}</MarkedText></span></h2>
            <div className={styles.reasons}>
              {why.groups.map(({ name, items }) => <div key={name}><h3>{name}</h3><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul></div>)}
            </div>
          </div>
        </section>

        <section className={styles.start}>
          <div className={styles.wrap}>
            <div className={styles.startHead}>
              <div className={styles.eyebrow}>{start.eyebrow}</div>
              <h2><Lines lines={start.title} /></h2>
            </div>
            <ConcernLayers />
          </div>
        </section>

        <section className={styles.care}>
          <div className={`${styles.wrap} ${styles.careGrid}`}>
            <div>
              <OutlineWord>{care.word}</OutlineWord>
              <div className={styles.eyebrow}>{care.eyebrow}</div>
              <h2><Lines lines={care.title} /></h2>
              <p className={styles.careText}><Lines lines={care.lines.map((text) => ({ text }))} /></p>
              <div className={styles.sign}>{care.signTitle} <b>{care.signName}</b></div>
            </div>
            <ul className={styles.checks}>
              {care.checks.map(({ name, text }) => <li key={name}><b>{name}</b><span>{text}</span></li>)}
            </ul>
          </div>
        </section>

        <section className={styles.consult}>
          <div className={styles.wrap}>
            <h2><Lines lines={consult.title} /></h2>
            <div className={styles.buttons}>
              {kakaoUrl ? <a className={styles.kakao} href={kakaoUrl} target="_blank" rel="noopener noreferrer" data-contact-type="kakao">{getText(content, "common.quick.kakao")}</a> : null}
              <a href={`tel:${phone.replace(/[^0-9+]/g, "")}`} data-contact-type="phone">{phone}</a>
            </div>
          </div>
        </section>

        <div className={styles.references}>
          <div className={styles.wrap}>
            <b>{references.title}</b>
            <ol>{references.items.map((item) => <li key={item} lang="en">{item}</li>)}</ol>
            <p>{references.note}</p>
          </div>
        </div>
      </div>

      <ColumnFooter content={content} />
      <FloatingQuickMenu content={content} compact homeIntro promotionOpen={promotionOpen} />
    </main>
  );
}
