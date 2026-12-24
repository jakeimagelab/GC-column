import { HomeVisionDissolve } from "@/components/motion/HomeVisionDissolve";
import type { Metadata } from "next";
import Image from "next/image";
import { Nanum_Myeongjo } from "next/font/google";
import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { ButtonLink } from "@/components/ButtonLink";
import { ColumnHeader } from "@/components/ColumnHeader";
import { ClinicOpenStatus } from "@/components/ClinicOpenStatus";
import { DevEditorMount } from "@/components/DevEditorMount";
import { EditableRichText } from "@/components/EditableRichText";
import { EquipmentCarousel } from "@/components/EquipmentCarousel";
import { FacilityGallery } from "@/components/FacilityGallery";
import { FloatingQuickMenu } from "@/components/FloatingQuickMenu";
import { FooterPolicyLinks } from "@/components/FooterPolicyLinks";
import { HomeAnsweredQuestions } from "@/components/HomeAnsweredQuestions";
import { HomeQuestionSearch, type HomeSearchColumn } from "@/components/HomeQuestionSearch";
import { HomeHero } from "@/components/HomeHero";
import { HomeInternalLinkGate } from "@/components/HomeInternalLinkGate";
import { HomeMobile, type MobileHomeFeature, type MobileHomeQuestion } from "@/components/HomeMobile";
import { HomePopups } from "@/components/HomePopups";
import { HomeQuestionTrigger } from "@/components/HomeQuestionTrigger";
import { HomeQuestionDialog } from "@/components/HomeQuestionDialog";
import { ImageSlot } from "@/components/ImageSlot";
import { KakaoMap } from "@/components/KakaoMap";
import { JsonLd } from "@/components/JsonLd";
import { DoctorFlipHome } from "@/components/motion/DoctorFlip";
import { DoctorReveal } from "@/components/motion/DoctorReveal";
import { MotionGroup } from "@/components/motion/MotionGroup";
import { OutlineWord } from "@/components/motion/OutlineWord";
import { SignatureMotion } from "@/components/motion/SignatureMotion";
import { getPublishedColumns } from "@/lib/columnsRepo";
import { getActiveHomePopups } from "@/lib/popupsRepo";
import { getActivePromotions } from "@/lib/promotionsRepo";
import { getEquipmentItems, getHeroSlides, getImage, getText, getVisionPrinciples, textEditProps } from "@/content/site-content-types";
import { editorialSlug } from "@/lib/column-display";
import { columnExcerpts, SITE_URL } from "@/content/site";
import { getCategory } from "@/content/treatments";
import { readPublicSiteContent } from "@/lib/contentStore";
import { formatDateKo, graph } from "@/lib/seo";
import { buildPublicMetadata } from "@/lib/seoSettings";
import { getClinicAddress, getDisplayedHours, getMapUrls } from "@/lib/site-info";
import { getSiteSettings } from "@/lib/siteSettings";
import { byPublication } from "@/lib/column-filters";
import { extractFirstNumber } from "@/lib/motion";
import { nanumPenScript } from "./fonts";
import styles from "./page.module.css";

const homeIntroFont = Nanum_Myeongjo({
  variable: "--font-home-intro-serif",
  weight: "400",
  preload: false,
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const content = await readPublicSiteContent();
  return buildPublicMetadata(content, { title: getText(content, "seo.home.title"), description: getText(content, "seo.home.description"), pathname: "/" });
}

function primaryHours(value: string) {
  return (value.split("/")[0] ?? value).trim().replaceAll("-", "–");
}

export default async function HomePage() {
  const [content, columns, popups, { geo }, promotions] = await Promise.all([readPublicSiteContent(), getPublishedColumns(), getActiveHomePopups(), getSiteSettings(), getActivePromotions()]);
  const promotionOpen = promotions.length > 0;
  // Links to column lists only show while a published column is there to read.
  const columnTreatments = [...new Set(columns.flatMap((column) => column.treatmentSlugs))];
  const columnCategories = [...new Set(columns.map((column) => column.categorySlug))];
  const searchColumns: HomeSearchColumn[] = columns.map((column) => ({
    slug: column.slug,
    category: getCategory(column.categorySlug)?.name ?? "",
    title: column.title,
    answer: columnExcerpts.home[editorialSlug(column)] ?? column.summary,
    keywords: column.keywords,
    faqs: column.faqs.flatMap((faq, index) => faq.a.trim() && !faq.needsReview && !faq.a.includes("[원장 확인]") ? [{ q: faq.q, id: `faq-${index + 1}` }] : []),
  }));
  const publishedColumns = columns.toSorted(byPublication);
  const featuredColumn = publishedColumns[0];
  const mobileFeatureColumn = columns.find((column) => editorialSlug(column) === "xerf-vs-thermage");
  const mobileQuestionColumns = [mobileFeatureColumn, columns.find((column) => column.slug === "ulthera-low-volume-face")];
  const mobileFeature: MobileHomeFeature | null = mobileFeatureColumn ? {
    slug: mobileFeatureColumn.slug,
    category: getCategory(mobileFeatureColumn.categorySlug)?.name ?? "리프팅",
    title: mobileFeatureColumn.title,
    summary: mobileFeatureColumn.summary,
    image: getImage(content, "home.latest.featureImage").src || "/uploads/glory-home-column-doctor-consultation-02.webp",
  } : null;
  const mobileQuestions: MobileHomeQuestion[] = [
    mobileQuestionColumns[0]?.faqs[0] ? { ...mobileQuestionColumns[0].faqs[0], href: `/column/${mobileQuestionColumns[0].slug}#faq-1` } : null,
    mobileQuestionColumns[0]?.faqs[1] ? { ...mobileQuestionColumns[0].faqs[1], href: `/column/${mobileQuestionColumns[0].slug}#faq-2` } : null,
    mobileQuestionColumns[1]?.faqs[0] ? { ...mobileQuestionColumns[1].faqs[0], q: "볼륨이 적은 얼굴도 울쎄라 괜찮나요?", href: `/column/${mobileQuestionColumns[1].slug}#faq-1` } : null,
  ].filter((question): question is MobileHomeQuestion => Boolean(question?.a.trim() && !question.needsReview && !question.a.includes("[원장 확인]")));
  const answeredQuestions = publishedColumns.flatMap((column) => column.faqs.map((faq, index) => ({
    ...faq,
    columnSlug: column.slug,
    faqId: `faq-${index + 1}`,
  }))).filter((faq) => faq.a.trim() && !faq.needsReview && !faq.a.includes("[원장 확인]"));
  const desktopAnsweredQuestions = answeredQuestions.slice(0, 4).map((faq) => ({
    id: `home-answer-${faq.columnSlug}-${faq.faqId}`,
    q: faq.q,
    answer: faq.summary?.trim() || faq.a,
  }));
  const slides = getHeroSlides(content);
  const equipment = getEquipmentItems(content);
  const principles = getVisionPrinciples(content);
  const careers = [0, 1, 2, 3, 4, 5].map((index) => ({ id: `home.doctor.career.${index}`, value: getText(content, `home.doctor.career.${index}`) }));
  const address = getClinicAddress(content);
  const lat = getText(content, "home.location.lat");
  const lng = getText(content, "home.location.lng");
  const { naver: naverUrl, kakao: mapKakaoUrl, google: googleUrl } = getMapUrls(content);
  const instagramUrl = getText(content, "clinic.sameAs.instagram");
  const youtubeUrl = getText(content, "clinic.sameAs.youtube");
  const blogUrl = getText(content, "clinic.sameAs.blog");
  const consultKakaoUrl = "https://pf.kakao.com/_xkRRPG";
  const featuredOverride = getImage(content, "home.latest.featureImage");
  const featuredImage = featuredOverride.src
    ? featuredOverride
    : featuredColumn?.listImage
      ? { ...featuredOverride, src: featuredColumn.listImage, alt: `${featuredColumn.title} 대표 이미지`, label: "홈페이지 특집 칼럼 대표 이미지" }
      : featuredOverride;
  const weekdayHours = primaryHours(getText(content, "clinic.hours.monday"));
  const saturdayHours = primaryHours(getText(content, "clinic.hours.saturday"));
  const customHours = geo.hours ? getDisplayedHours(content) : undefined;
  const pageGraph = graph(content, [{ "@type": "WebPage", "@id": `${SITE_URL}/#webpage`, url: SITE_URL, name: getText(content, "seo.home.title"), description: getText(content, "seo.home.description"), inLanguage: "ko-KR", isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#clinic` } }]);

  return (<>
    <main className={`pageFrame ${styles.page} ${homeIntroFont.variable}`} data-home-navigation-scope data-home-intro suppressHydrationWarning>
      <ColumnHeader content={content} variant="overlay" page="home" mobileClinicNavigation promotionOpen={promotionOpen} columnCategories={columnCategories} />
      <HomeInternalLinkGate />
      <div className={styles.introWrap}>
        <section className={styles.introScene} id="home-hero" aria-labelledby="home-intro-title">
          <HomeHero slides={slides} introImage={getImage(content, "home.intro.sceneImage")} introTitle={getText(content, "home.intro.title")} />
        </section>
      </div>
      <HomeMobile
        content={content}
        columns={searchColumns}
        feature={mobileFeature}
        questions={mobileQuestions}
        answerCount={answeredQuestions.length}
        naverUrl={naverUrl}
        kakaoMapUrl={mapKakaoUrl}
        googleUrl={googleUrl}
        consultKakaoUrl={consultKakaoUrl}
        weekdayHours={weekdayHours}
        saturdayHours={saturdayHours}
        customHours={customHours}
        columnTreatments={columnTreatments}
        columnCategories={columnCategories}
      />

      <div className={styles.desktopHome}>
      <HomeQuestionSearch columns={searchColumns} content={content} />

      <DoctorReveal className={styles.doctorSection} id="doctor" scrollWorldScene flipRoot>
        <OutlineWord className={styles.directorOutline} text="DIRECTOR" fill="#fff" scrollWorldLayer="counter" flipRole="word" />
        <div className={styles.doctorPhotoWrap} data-scroll-world-layer="depth"><div data-doctor-flip="plane" /><ImageSlot className={styles.doctorPhoto} label="" alt="" align="end" editId="home.doctor.photo" image={getImage(content, "home.doctor.photo")} unoptimized motionRole="doctor-photo" /></div>
        <div className={styles.doctorCopy} data-scroll-world-layer="copy">
          <span data-doctor-flip="eyebrow" {...textEditProps("home.doctor.eyebrow")}>{getText(content, "home.doctor.eyebrow")}</span><h2 data-doctor-flip="name"><EditableRichText id="home.doctor.title" value={getText(content, "home.doctor.title")} /></h2>
          <div className={styles.years} data-doctor-flip="years"><EditableRichText id="home.doctor.years" value={getText(content, "home.doctor.years")} countValue={extractFirstNumber(getText(content, "home.doctor.years"))} /></div>
          <div className={styles.careers} data-doctor-late>{careers.map((career) => <span key={career.id} data-motion-career {...textEditProps(career.id)}>{career.value}</span>)}</div>
          <div className={styles.doctorButtons} data-doctor-late><ButtonLink href="/doctor/lee-ho" variant="dark"><span {...textEditProps("home.doctor.profileAction")}>{getText(content, "home.doctor.profileAction")}</span></ButtonLink></div>
        </div>
      </DoctorReveal>

      <section className={styles.vision} id="vision" data-home-vision data-scroll-world-scene>
        <HomeVisionDissolve />
        <div className={styles.visionSticky}>
          <div className={styles.visionBackdrop} aria-hidden="true">
            <Image src="/uploads/glory-treatment-pigment-1.webp" alt="" fill sizes="100vw" />
            <i />
          </div>
          <OutlineWord className={styles.visionOutline} text="GLORY" fill="transparent" stroke="#cdbead" outerStroke centered />
          <div className={styles.visionInner}>
            <div className={styles.visionCopy}><span {...textEditProps("home.vision.eyebrow")}>{getText(content, "home.vision.eyebrow")}</span><h2><EditableRichText id="home.vision.title" value={getText(content, "home.vision.title")} /></h2><p><EditableRichText id="home.vision.description" value={getText(content, "home.vision.description")} /></p><div className={styles.signature}><span {...textEditProps("home.vision.signatureTitle")}>{getText(content, "home.vision.signatureTitle")}</span><b className={nanumPenScript.className} {...textEditProps("home.vision.signatureName")}>{getText(content, "home.vision.signatureName")}</b><SignatureMotion className={styles.signatureImage} editId="home.vision.signatureImage" image={getImage(content, "home.vision.signatureImage")} fallbackText="" /></div></div>
            <div className={styles.principles}>
              {principles.map((principle) => {
                const prefix = `home.vision.principles.${principle.num}`;
                return <article key={principle.num}><small {...textEditProps(`${prefix}.num`)}>{principle.num}</small><h3 {...textEditProps(`${prefix}.title`)}>{principle.title}</h3><p {...textEditProps(`${prefix}.desc`)}>{principle.desc}</p></article>;
              })}
            </div>
          </div>
        </div>
      </section>

      <EquipmentCarousel items={equipment} content={content} columnTreatments={columnTreatments} />

      <section className={styles.latestSection} id="latest-column" data-scroll-world-scene>
        <OutlineWord className={styles.columnOutline} text="COLUMN" fill="#fff" scrollWorldLayer="counter" />
        <div className={styles.latestHeading} data-scroll-world-layer="copy"><div><span {...textEditProps("home.latest.eyebrow")}>{getText(content, "home.latest.eyebrow")}</span><h2><EditableRichText id="home.latest.title" value={getText(content, "home.latest.title")} /></h2></div><Link href="/column" {...textEditProps("home.latest.all")}>{getText(content, "home.latest.all")}</Link></div>
        <MotionGroup className={styles.latestGrid} scrollWorldLayer="depth">
          {featuredColumn ? <article className={styles.featureArticle} data-motion-item>
            <Link className={styles.latestCardLink} href={`/column/${featuredColumn.slug}`}>
              <ImageSlot className={styles.latestPhoto} label="" alt="" align="end" editId="home.latest.featureImage" image={featuredImage} sizes="(max-width: 900px) 100vw, 56vw" transitionOrigin />
              <span>{getCategory(featuredColumn.categorySlug)?.name}</span>
              <b>{featuredColumn.title}</b>
              <p>{columnExcerpts.home[editorialSlug(featuredColumn)] ?? featuredColumn.summary}</p>
            </Link>
            <small><Link href="/doctor/lee-ho">{featuredColumn.author}</Link>{featuredColumn.publishedAt ? <> · <time dateTime={featuredColumn.publishedAt}>{formatDateKo(featuredColumn.publishedAt)}</time></> : null}</small>
          </article> : null}
          <section className={styles.answeredQuestions} data-motion-item aria-labelledby="answered-questions-title">
            <div className={styles.questionListHeading}><h3 id="answered-questions-title" {...textEditProps("home.latest.questionsTitle")}>{getText(content, "home.latest.questionsTitle")}</h3><span><span {...textEditProps("home.latest.answerCountPrefix")}>{getText(content, "home.latest.answerCountPrefix")}</span> {answeredQuestions.length}<span {...textEditProps("home.latest.answerCountSuffix")}>{getText(content, "home.latest.answerCountSuffix")}</span></span></div>
            <HomeAnsweredQuestions questions={desktopAnsweredQuestions} />
            <div className={styles.questionCta}><p><span {...textEditProps("home.latest.ctaLine1")}>{getText(content, "home.latest.ctaLine1")}</span><strong {...textEditProps("home.latest.ctaLine2")}>{getText(content, "home.latest.ctaLine2")}</strong></p><HomeQuestionTrigger className={styles.questionCtaButton} editId="home.latest.ctaButton" label={getText(content, "home.latest.ctaButton")} /></div>
          </section>
        </MotionGroup>
      </section>

      <FacilityGallery content={content} />

      <section className={styles.location} id="location" data-scroll-world-scene>
        <KakaoMap className={styles.map} apiKey={process.env.NEXT_PUBLIC_KAKAO_MAP_KEY ?? ""} address={getText(content, "clinic.address.street")} lat={lat} lng={lng} fallbackEditId="home.location.map" fallbackImage={getImage(content, "home.location.map")} scrollWorldLayer="depth" />
        <div data-scroll-world-layer="copy"><span {...textEditProps("home.location.eyebrow")}>{getText(content, "home.location.eyebrow")}</span><h2><EditableRichText id="home.location.title" value={getText(content, "home.location.title")} /></h2><dl><div><dt {...textEditProps("home.location.addressLabel")}>{getText(content, "home.location.addressLabel")}</dt><dd>{address}</dd></div><div><dt {...textEditProps("home.location.subwayLabel")}>{getText(content, "home.location.subwayLabel")}</dt><dd {...textEditProps("home.location.subway")}>{getText(content, "home.location.subway")}</dd></div><div><dt {...textEditProps("home.location.hoursLabel")}>{getText(content, "home.location.hoursLabel")}</dt><dd>{getDisplayedHours(content)} <ClinicOpenStatus content={content} /></dd></div><div><dt {...textEditProps("home.location.parkingLabel")}>{getText(content, "home.location.parkingLabel")}</dt><dd {...textEditProps("home.location.parking")}>{getText(content, "home.location.parking")}</dd></div><div><dt {...textEditProps("home.location.phoneLabel")}>{getText(content, "home.location.phoneLabel")}</dt><dd><a href="tel:0269587525" {...textEditProps("common.clinic.phone")}>{getText(content, "common.clinic.phone")}</a></dd></div></dl><div className={styles.mapButtons}><ButtonLink href={naverUrl} editId="home.location.naverUrl" target="_blank" rel="noopener noreferrer"><span {...textEditProps("home.location.naver")}>{getText(content, "home.location.naver")}</span></ButtonLink><ButtonLink href={mapKakaoUrl} editId="home.location.kakaoUrl" target="_blank" rel="noopener noreferrer" variant="outline"><span {...textEditProps("home.location.kakao")}>{getText(content, "home.location.kakao")}</span></ButtonLink><ButtonLink href={googleUrl} editId="home.location.googleUrl" target="_blank" rel="noopener noreferrer" variant="outline"><span {...textEditProps("home.location.google")}>{getText(content, "home.location.google")}</span></ButtonLink></div></div>
      </section>

      <MotionGroup as="section" className={styles.consultBand} label="상담 안내">
        <div className={styles.consultCopy} data-motion-item>
          <span {...textEditProps("home.consult.eyebrow")}>{getText(content, "home.consult.eyebrow")}</span>
          <h2><EditableRichText id="home.consult.title" value={getText(content, "home.consult.title")} /></h2>
          <p><span {...textEditProps("clinic.address.street")}>{getText(content, "clinic.address.street")}</span> · <span {...textEditProps("home.location.subway")}>{getText(content, "home.location.subway")}</span> · <span {...textEditProps("home.consult.weekdayLabel")}>{getText(content, "home.consult.weekdayLabel")}</span> {weekdayHours} · <span {...textEditProps("home.consult.saturdayLabel")}>{getText(content, "home.consult.saturdayLabel")}</span> {saturdayHours}</p>
        </div>
        <div className={styles.consultActions} data-motion-item>
          {consultKakaoUrl ? <a className={styles.consultKakao} href={consultKakaoUrl} target="_blank" rel="noopener noreferrer"><span {...textEditProps("home.consult.kakao")}>{getText(content, "home.consult.kakao")}</span></a> : null}
          <a className={styles.consultPhone} href="tel:0269587525"><span {...textEditProps("common.clinic.phone")}>{getText(content, "common.clinic.phone")}</span></a>
        </div>
      </MotionGroup>

      <footer className={styles.footer} data-scroll-world-scene data-scroll-world-strength="soft"><div data-scroll-world-layer="copy"><BrandMark image={getImage(content, "common.header.logo")} name={getText(content, "common.brand.name")} footer /><p><EditableRichText id="home.footer.businessInfo" value={getText(content, "home.footer.businessInfo")} /></p><FooterPolicyLinks content={content} /><p {...textEditProps("home.footer.notice")}>{getText(content, "home.footer.notice")}</p></div><nav aria-label="푸터 메뉴" data-scroll-world-layer="counter"><div><Link href="/column">원장 칼럼</Link>{instagramUrl ? <a href={instagramUrl} target="_blank" rel="noopener noreferrer">인스타그램</a> : null}{youtubeUrl ? <a href={youtubeUrl} target="_blank" rel="noopener noreferrer">유튜브</a> : null}{blogUrl ? <a href={blogUrl} target="_blank" rel="noopener noreferrer">블로그</a> : null}</div><div><a href="/rss.xml">RSS</a><a href="/sitemap.xml">사이트맵</a></div></nav></footer>

      <FloatingQuickMenu content={content} homeIntro promotionOpen={promotionOpen} />
      </div>

      <JsonLd value={pageGraph} />
      <HomeQuestionDialog content={content} />
      <DevEditorMount page="home" content={content} />
      {/* Last in the tree: its layout effect runs after the intro has sized the page. */}
      <DoctorFlipHome photoSrc={getImage(content, "home.doctor.photo").src || undefined} />
    </main>
    {popups.length ? <HomePopups popups={popups} /> : null}
  </>);
}
