import Image from "next/image";
import Link from "next/link";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { ColumnHeader } from "@/components/ColumnHeader";
import type { SiteContent } from "@/content/site-content-types";
import type { Column } from "@/content/types";
import { getCategory, getTreatmentCategoryPath, treatmentPageHref } from "@/content/treatments";
import { getTreatmentHero } from "@/content/treatments/heroes";
import { getPublicTreatmentFaqs, getTreatmentReviewDate, getTreatmentShortAnswer, isTreatmentTextPublic } from "@/content/treatments/public";
import { isDescentMechanism, isIllustratedMechanism, isScreenMechanism, type ReviewableValue, type TreatmentDetail, type TreatmentFaq } from "@/content/treatments/types";
import { TreatmentCompareFigures } from "./TreatmentCompareFigures";
import { TreatmentDepthTips } from "./TreatmentDepthTips";
import { TreatmentDescentScroll } from "./TreatmentDescentScroll";
import { TreatmentEffectorTips } from "./TreatmentEffectorTips";
import { TreatmentFaceLightArt, TreatmentFaceLightDefs } from "./TreatmentFaceLights";
import { TreatmentFaceScroll } from "./TreatmentFaceScroll";
import { ConsultBand } from "@/components/ConsultBand";
import { SiteFooter } from "@/components/SiteFooter";
import { TreatmentHero, TreatmentSceneBackground, TreatmentSceneHero } from "./TreatmentHero";
import { TreatmentLayersScroll } from "./TreatmentLayersScroll";
import { TreatmentMoreRow } from "./TreatmentMoreRow";
import { TreatmentMotionCards } from "./TreatmentMotionCards";
import { TreatmentReveal } from "./TreatmentReveal";
import { TreatmentSceneOpening } from "./TreatmentSceneOpening";
import { TreatmentScreenScroll } from "./TreatmentScreenScroll";
import { TreatmentShotsScroll } from "./TreatmentShotsScroll";
import { TreatmentStepsScroll } from "./TreatmentStepsScroll";
import { TreatmentSuitsList } from "./TreatmentSuitsList";
import type { TreatmentSwitcherItem } from "./TreatmentSwitcher";
import { TreatmentTipScroll } from "./TreatmentTipScroll";
import { TreatmentTipZoom } from "./TreatmentTipZoom";
import { TreatmentTogetherScroll } from "./TreatmentTogetherScroll";
import styles from "./TreatmentDetailTemplate.module.css";
import scene from "./TreatmentScenes.module.css";
import story from "./TreatmentStory.module.css";

export type RelatedTreatmentColumn = Pick<Column, "slug" | "categorySlug" | "title" | "publishedAt" | "updatedAt">;

const showReview = process.env.NEXT_PUBLIC_SHOW_REVIEW === "true";
const REVIEW_TOKEN = /[ \t]*\[원장 확인\][ \t]*/g;

function cleanReviewText(value: string) {
  return value.replace(REVIEW_TOKEN, " ").replace(/[ \t]{2,}/g, " ").trim();
}

// `spaced`: a space before each break, for text whose breaks are hidden on wide
// screens.
function Lines({ text, spaced = false }: { text: string; spaced?: boolean }) {
  return cleanReviewText(text).split("\n").map((line, index, lines) => (
    <Fragment key={`${line}-${index}`}>{line}{index < lines.length - 1 ? <>{spaced ? " " : null}<br /></> : null}</Fragment>
  ));
}

function GlanceLines({ text, strong = "진피층" }: { text: string; strong?: string }) {
  return cleanReviewText(text).split("\n").map((line, index, lines) => {
    const parts = line.split(strong);
    return (
      <Fragment key={`${line}-${index}`}>
        {parts.map((part, partIndex) => (
          <Fragment key={`${part}-${partIndex}`}>
            {part}{partIndex < parts.length - 1 ? <strong>{strong}</strong> : null}
          </Fragment>
        ))}
        {index < lines.length - 1 ? <br /> : null}
      </Fragment>
    );
  });
}

function PromiseQuote({ text }: { text: string }) {
  const lines = cleanReviewText(text).split("\n");
  return lines.map((line, index) => (
    <Fragment key={`${line}-${index}`}>
      {index === 0 ? line : <strong>{line}</strong>}
      {index < lines.length - 1 ? <br /> : null}
    </Fragment>
  ));
}

function ReviewMark({ dark = false }: { dark?: boolean }) {
  return showReview ? <span className={`${styles.reviewMark} ${dark ? styles.reviewMarkDark : ""}`}>[원장 확인]</span> : null;
}

function ReviewValue({ item, dark = false }: { item: ReviewableValue; dark?: boolean }) {
  if (item.needsReview && !showReview) return null;
  const text = cleanReviewText(item.value);
  return <>{text ? <Lines text={text} /> : null}{item.needsReview ? <ReviewMark dark={dark} /> : null}</>;
}

function SectionHeading({ eyebrow, title, description }: { eyebrow: string; title: ReactNode; description?: string }) {
  return (
    <header className={styles.sectionHeading}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h2>{title}</h2>
      {description ? <p className={styles.headingDescription}><Lines text={description} /></p> : null}
    </header>
  );
}

// A line break in an answer is kept on wide screens only (mockup: <br class="pc">).
// With `mobileLineEnds`, phones also break after each of those phrases; a
// "\n" right after one breaks on every screen. The text is in the page once.
function FaqAnswer({ text, mobileLineEnds }: { text: string; mobileLineEnds?: string[] }) {
  if (!mobileLineEnds?.length) return text.split("\n").map((line, index, lines) => (
    <Fragment key={`${line}-${index}`}>{line}{index < lines.length - 1 ? <><br className={story.pc} /> </> : null}</Fragment>
  ));
  const ends = new Set<number>();
  for (const phrase of mobileLineEnds) {
    for (let at = text.indexOf(phrase); at >= 0; at = text.indexOf(phrase, at + 1)) ends.add(at + phrase.length);
  }
  const parts: ReactNode[] = [];
  let start = 0;
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    const phoneEnd = ends.has(at);
    if (char !== "\n" && !(phoneEnd && char === " ")) continue;
    parts.push(text.slice(start, at));
    if (char === "\n") parts.push(phoneEnd ? <br key={at} /> : <Fragment key={at}><br className={story.pc} /> </Fragment>);
    else parts.push(<Fragment key={at}><br className={story.mb} /> </Fragment>);
    start = at + 1;
  }
  parts.push(text.slice(start));
  return parts;
}

function VisibleFaqs({ faqs }: { faqs: TreatmentFaq[] }) {
  return (
    <div className={story.fqList}>
      {faqs.map((faq, index) => (
        <details key={faq.q} open={index === 0}>
          <summary>
            <small>Q {String(index + 1).padStart(2, "0")}</small>
            <b>{faq.qMobileLineEnd ? <FaqAnswer text={faq.q} mobileLineEnds={[faq.qMobileLineEnd]} /> : faq.q}</b>
            <i aria-hidden="true" />
          </summary>
          <p><FaqAnswer text={showReview ? cleanReviewText(faq.a) : faq.a} mobileLineEnds={faq.mobileLineEnds} />{faq.needsReview ? <ReviewMark /> : null}</p>
        </details>
      ))}
    </div>
  );
}

// Column titles break at their comma: always in the related-column card
// (mockup), and in the nearby list only when the line is too short.
// 은/는 after a name: by the last Hangul syllable's final consonant; a name
// ending in Latin letters (써마지FLX) keeps 는.
function topicJosa(name: string) {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 ? "은" : "는";
}

// Title text with "\n": the first line plain, the rest bold (mockup h2).
// `light` plain lines instead share one bold part after them.
function SplitTitle({ text, light = 1 }: { text: string; light?: number }) {
  const [first, ...rest] = text.split("\n");
  if (light > 1) {
    // The space keeps the words apart where a break is hidden.
    const lines = [first, ...rest];
    return <>{lines.slice(0, light).map((line) => <Fragment key={line}>{line} <br /></Fragment>)}<b>{lines.slice(light).map((line, index) => <Fragment key={line}>{index ? <> <br /></> : null}{line}</Fragment>)}</b></>;
  }
  return <>{first}{rest.map((line) => <Fragment key={line}><br /><b>{line}</b></Fragment>)}</>;
}

function splitTitle(title: string) {
  const at = title.indexOf(", ");
  return at < 0 ? [title] : [title.slice(0, at + 1), title.slice(at + 2)];
}

function CompareTable({ treatment }: { treatment: Extract<TreatmentDetail, { kind: "device" }> }) {
  if (!treatment.compare) return null;
  const rows = treatment.compare.rows.filter((row) => showReview || (!row.needsReview && row.values.every(isTreatmentTextPublic)));
  if (!rows.length) return null;
  return (
    <>
      <p className={styles.mobileScrollHint}>← 옆으로 넘겨보세요</p>
      <div className={styles.tableFrame}>
        <div className={styles.tableScroll} tabIndex={0} aria-label={`${treatment.name} 리프팅 장비 비교표`}>
          <table>
            {treatment.compare.caption ? <caption>{treatment.compare.caption}</caption> : null}
            <thead><tr>{treatment.compare.columns.map((column, index) => <th className={index === treatment.compare?.highlightColumn ? styles.highlightHead : ""} scope="col" key={column}>{column}</th>)}</tr></thead>
            <tbody>
              {rows.map((row) => <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {row.values.map((value, index) => <td className={index + 1 === treatment.compare?.highlightColumn ? styles.highlightCell : ""} key={`${row.label}-${index}`}>
                  {row.needsReview ? <><span>{cleanReviewText(value)}</span><ReviewMark /></> : value}
                </td>)}
              </tr>)}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function InjectionSections({ treatment }: { treatment: Extract<TreatmentDetail, { kind: "injection" }> }) {
  const products = treatment.products?.filter((item) => showReview || !item.needsReview) ?? [];
  const areas = treatment.areas?.filter((item) => showReview || !item.needsReview) ?? [];
  const showDuration = treatment.duration && (showReview || !treatment.duration.needsReview);
  return (
    <>
      {products.length ? <TreatmentReveal className={styles.section}><section className={styles.sectionRow}><SectionHeading eyebrow="PRODUCTS" title={<>어떤 <b>제품을 쓰나요?</b></>} /><div className={styles.lineList}>{products.map((item) => <article key={item.name}><b>{item.name}</b><p>{cleanReviewText(item.desc)}</p>{item.needsReview ? <ReviewMark /> : null}</article>)}</div></section></TreatmentReveal> : null}
      {areas.length ? <TreatmentReveal className={styles.section}><section className={styles.sectionRow}><SectionHeading eyebrow="AREAS · AMOUNT" title={<>어디에, <b>얼마나 넣나요?</b></>} /><div className={styles.lineList}>{areas.map((item) => <article key={item.area}><b>{item.area}</b><p>{cleanReviewText(item.note)}</p>{item.needsReview ? <ReviewMark /> : null}</article>)}</div></section></TreatmentReveal> : null}
      {showDuration && treatment.duration ? <TreatmentReveal className={styles.section}><section className={styles.sectionRow}><SectionHeading eyebrow="DURATION" title={<>효과는 <b>얼마나 유지되나요?</b></>} /><div className={styles.largeAnswer}><ReviewValue item={treatment.duration} /></div></section></TreatmentReveal> : null}
    </>
  );
}

export function TreatmentDetailTemplate({ treatment, content, relatedColumns, featuredColumn, promotionOpen = false, columnCategories, categoryTreatments = [] }: { treatment: TreatmentDetail; content: SiteContent; relatedColumns: RelatedTreatmentColumn[]; featuredColumn?: RelatedTreatmentColumn; promotionOpen?: boolean; columnCategories?: readonly string[]; categoryTreatments?: readonly TreatmentSwitcherItem[] }) {
  const category = getCategory(treatment.category);
  const categoryName = category?.name ?? treatment.category;
  const categoryPath = getTreatmentCategoryPath(treatment.category);
  const kakaoUrl = "https://pf.kakao.com/_xkRRPG";
  const visibleGlanceItems = treatment.glance.items.filter((item) => showReview || !item.needsReview);
  const showGlanceVideo = Boolean(treatment.glance.video?.src || (showReview && treatment.glance.video));
  const showForYou = treatment.forYou && (showReview || !treatment.forYou.needsReview) && (treatment.forYou.recommend.length || treatment.forYou.consultFirst.length);
  const visiblePain = treatment.painResult && (showReview || !treatment.painResult.pain.needsReview);
  const visibleResult = treatment.painResult && (showReview || !treatment.painResult.result.needsReview);
  const showPainResult = visiblePain || visibleResult;
  const showCare = treatment.care && (showReview || !treatment.care.needsReview) && (treatment.care.before.length || treatment.care.after.length);
  const storyLayout = treatment.layout === "story";
  const shortAnswer = getTreatmentShortAnswer(treatment);
  const reviewedAt = getTreatmentReviewDate(treatment);
  const visibleFaqs = showReview ? treatment.faq : getPublicTreatmentFaqs(treatment.faq);
  const relatedColumn = treatment.relatedColumnSlug ? featuredColumn ?? relatedColumns.find((column) => column.slug === treatment.relatedColumnSlug) : relatedColumns[0];
  const theme = {
    "--tx-accent": treatment.accent,
    "--tx-accent-soft": treatment.accentSoft,
    "--tx-accent-light": treatment.accentLight,
    ...(treatment.point ? { "--tx-point": treatment.point } : {}),
  } as CSSProperties;
  const heroVisual = getTreatmentHero(treatment.slug);
  const heroChips = treatment.hero.chips.filter((chip) => showReview || !chip.needsReview);

  const device = treatment.kind === "device" ? treatment : null;
  const mechanism = device?.mechanism && (showReview || !device.mechanism.needsReview) ? device.mechanism : undefined;
  const compareRows = device?.compare?.rows.filter((row) => showReview || (!row.needsReview && row.values.every(isTreatmentTextPublic))) ?? [];
  const genuine = device?.genuine
    ?.map((item, index) => ({ item, index }))
    .filter(({ item }) => showReview || !item.needsReview) ?? [];
  const handpieceTips = device?.handpieceTips;
  const scrollTips = handpieceTips?.scrollTips;
  const tipNote = handpieceTips?.note && (showReview || !handpieceTips.noteNeedsReview)
    ? <>{cleanReviewText(handpieceTips.note)}{handpieceTips.noteNeedsReview ? <ReviewMark dark /> : null}</>
    : null;
  // With the shots or together section, the genuine items sit under it instead.
  const shots = device?.shots;
  const together = device?.together;
  const showDeviceDark = Boolean(handpieceTips || (genuine.length && !shots && !together));
  const genuineLabel = (item: { label?: string }, index: number) => item.label ?? ["GENUINE", "ONE TIP", "CERTIFICATE"][index] ?? `CHECK ${index + 1}`;
  const headingName = treatment.headingName ?? treatment.name;
  const mechanismTitle = <>{treatment.name}{topicJosa(treatment.name)}<br /><b>어떻게 작용하나요?</b></>;
  const glanceTitle = <>{headingName},<br /><b>{storyLayout ? "어떤 시술인가요?" : "한눈에 보기"}</b></>;
  const heroProps = heroVisual ? {
    visual: heroVisual,
    categoryName,
    categoryPath,
    kakaoUrl,
    chips: heroChips,
    reviewer: reviewedAt ? { name: `${treatment.doctor.title} ${treatment.doctor.name}`, date: reviewedAt } : undefined,
  } : undefined;
  // The hero and AT A GLANCE open the device-screen scene (울쎄라) instead of
  // being sections of their own.
  const openingScreen = heroProps && mechanism && isScreenMechanism(mechanism) && mechanism.screen.withHero ? mechanism : undefined;
  // The same for the skin-descent scene (세르프).
  const openingDescent = heroProps && mechanism && isDescentMechanism(mechanism) ? mechanism : undefined;
  // The shared scenes (티타늄, 온다, 올리지오, 튠페이스, 슈링크).
  const scenes = heroProps ? device?.scenes : undefined;
  const sceneCards = scenes ? {
    ...scenes.cards,
    items: scenes.cards.items.filter((item) => !item.needsReview && [item.label, item.title, ...item.lines].every(isTreatmentTextPublic)),
  } : undefined;
  const hasOpening = Boolean(openingScreen || openingDescent || scenes);
  const openingGlance = <>
    <p className={story.label}>AT A GLANCE</p>
    <h2 className={story.title} id="glance-title">{glanceTitle}</h2>
    <p className={story.gq}><GlanceLines text={treatment.glance.lead} strong={treatment.glance.strong} /></p>
  </>;
  const genuineList = genuine.length ? <ul className={story.gn}>{genuine.map(({ item, index }) => <li key={item.title}><small>{genuineLabel(item, index)}</small><h3>{item.title}</h3><p><Lines text={item.desc} />{item.needsReview ? <ReviewMark /> : null}</p></li>)}</ul> : null;
  const hollow = device?.hollow;
  const hollowSection = hollow ? <section className={`${story.story} ${story.hol}`} aria-labelledby="hollow-title">
    <div className={story.wrap}>
      <div>
        <p className={story.label}>{hollow.eyebrow ?? "BEFORE YOU DECIDE"}</p>
        <h2 className={story.title} id="hollow-title"><SplitTitle text={hollow.title} light={hollow.lightLines} /></h2>
      </div>
      <div>
        <Image className={story.holImage} src={hollow.image.src} alt={hollow.image.alt} width={1448} height={1086} sizes="(max-width: 760px) calc(100vw - 40px), (max-width: 1180px) calc(100vw - 80px), 840px" />
        <ol>{hollow.items.map((item, index) => <li key={item.title}><small>{String(index + 1).padStart(2, "0")}</small><h3>{item.title}</h3><p><Lines text={item.desc} /></p></li>)}</ol>
        {hollow.link ? <Link className={story.more} href={hollow.link.href}>{hollow.link.label}</Link> : null}
      </div>
    </div>
  </section> : null;

  return (
    <>
      {/* Outside <main>: its overflow: clip can carry the fixed header away on iPhones. */}
      <ColumnHeader content={content} variant="overlay" page="home" lightOnScroll promotionOpen={promotionOpen} heroTone={heroVisual?.tone} columnCategories={columnCategories} />
    <main className={`${styles.page} ${treatment.point ? story.pointTheme : ""}${treatment.variant ? ` ${story[treatment.variant]}` : ""}`} style={theme}>
      {heroProps && openingScreen ? (
        <TreatmentScreenScroll
          title={mechanismTitle}
          steps={openingScreen.steps}
          screen={openingScreen.screen}
          intro={{
            background: <TreatmentSceneBackground visual={heroProps.visual} />,
            hero: <TreatmentSceneHero {...heroProps} />,
            glance: openingGlance,
          }}
        />
      ) : heroProps && openingDescent ? (
        <TreatmentDescentScroll
          background={<TreatmentSceneBackground visual={heroProps.visual} />}
          hero={<TreatmentSceneHero {...heroProps} />}
          glance={openingGlance}
          title={mechanismTitle}
          steps={openingDescent.steps}
          descent={openingDescent.descent}
          device={heroProps.visual.image}
        />
      ) : heroProps && scenes ? (
        <TreatmentSceneOpening
          background={<TreatmentSceneBackground visual={heroProps.visual} />}
          hero={<TreatmentSceneHero {...heroProps} />}
          glance={openingGlance}
          scene={scenes.opening}
          device={heroProps.visual.image}
          color={heroProps.visual.backgroundColor}
          dark={heroProps.visual.tone === "dark"}
        />
      ) : <div className={styles.heroFrame} data-switcher-hide="">
        {heroProps ? <TreatmentHero {...heroProps} /> : null}
      </div>}

      {shortAnswer ? <section className={`${styles.sectionRow} ${styles.shortAnswer}`} aria-label="핵심 답변">
        <SectionHeading eyebrow="핵심 답변" title={shortAnswer.question} />
        <p><Lines text={shortAnswer.answer} /></p>
      </section> : null}

      {!hasOpening && treatment.relatedColumnsTitle && relatedColumns.length ? <section className={`${story.story} ${story.col}`} aria-labelledby="related-columns">
        <div className={story.wrap}>
          <h2 id="related-columns">{treatment.relatedColumnsTitle}</h2>
          <ul>{relatedColumns.map((column) => <li key={column.slug}><Link href={`/column/${column.slug}`}><span>{splitTitle(column.title).map((part, index) => <Fragment key={part}>{index ? " " : null}<span>{part}</span></Fragment>)}</span><i aria-hidden="true">→</i></Link></li>)}</ul>
        </div>
      </section> : null}

      {hasOpening ? null : <section className={`${story.story} ${story.gl}`} aria-labelledby="glance-title">
        <div className={story.wrap}>
          <div>
            <p className={story.label}>AT A GLANCE</p>
            <h2 className={story.title} id="glance-title">{glanceTitle}</h2>
          </div>
          <div className={showGlanceVideo ? styles.glanceBodyWithVideo : undefined}>
            <div>
              <p className={story.q}><GlanceLines text={treatment.glance.lead} strong={treatment.glance.strong} /></p>
              {visibleGlanceItems.length ? <dl className={styles.glanceItems}>{visibleGlanceItems.map((item) => <div key={item.label}><dt>{item.label}</dt><dd><ReviewValue item={item} /></dd></div>)}</dl> : null}
            </div>
            {showGlanceVideo && treatment.glance.video ? <div className={`${styles.videoCard} ${treatment.glance.video.src ? "" : styles.videoPlaceholder}`} aria-label={treatment.glance.video.label}>
              {treatment.glance.video.src ? <video controls preload="metadata" src={treatment.glance.video.src} /> : <span className={styles.videoPlay} aria-hidden="true">▶</span>}
              <small>DOCTOR&apos;S ANSWER · 0:30</small>
              <b><Lines text={treatment.glance.video.label} /></b>
              {!treatment.glance.video.src ? <span className={styles.videoReviewNote}>[12월 촬영 · 세로 영상 · 자막 포함]</span> : null}
            </div> : null}
          </div>
        </div>
      </section>}

      {showForYou && treatment.forYou ? <TreatmentReveal className={`${styles.section} ${styles.softSection}`}>
        <section className={styles.sectionRow} aria-labelledby="for-you-title">
          <SectionHeading eyebrow="FOR YOU" title={<>어떤 분께<br /><b>맞나요?</b></>} />
          <div className={styles.forYouGrid} id="for-you-title">
            <div><h3>이런 분께 권합니다</h3><ul className={styles.dotList}>{treatment.forYou.recommend.map((item, index) => <li key={`${item}-${index}`}>{cleanReviewText(item)}{treatment.forYou?.needsReview ? <ReviewMark /> : null}</li>)}</ul></div>
            <div><h3>이런 경우는 먼저 상담합니다</h3><ul className={`${styles.dotList} ${styles.hollowList}`}>{treatment.forYou.consultFirst.map((item, index) => <li key={`${item}-${index}`}>{cleanReviewText(item)}{treatment.forYou?.needsReview ? <ReviewMark /> : null}</li>)}</ul></div>
          </div>
        </section>
      </TreatmentReveal> : null}

      {hasOpening ? null : device && mechanism && isScreenMechanism(mechanism) ? (
        <TreatmentScreenScroll title={mechanismTitle} steps={mechanism.steps} screen={mechanism.screen} />
      ) : device && mechanism && isIllustratedMechanism(mechanism) ? (
        <TreatmentStepsScroll title={mechanismTitle} steps={mechanism.steps} handpiece={mechanism.handpiece} />
      ) : device && mechanism ? <TreatmentReveal className={styles.section}>
        <section className={styles.sectionRow} aria-labelledby="mechanism-title">
          <SectionHeading eyebrow="HOW IT WORKS" title={mechanismTitle} description={mechanism.lead} />
          <div className={styles.mechanismContent} id="mechanism-title">
            <TreatmentReveal mode="line" className={styles.mechanismLine}><span /></TreatmentReveal>
            <ol className={styles.mechanismSteps}>{mechanism.steps.map((step, index) => typeof step === "string" ? <li key={step}><span>{String(index + 1).padStart(2, "0")}</span><p><Lines text={step} /></p>{mechanism.needsReview ? <ReviewMark /> : null}</li> : null)}</ol>
            {mechanism.illustration?.src ? <TreatmentReveal mode="zoom" className={styles.mechanismVisual}><Image src={mechanism.illustration.src} alt={mechanism.illustration.alt} fill sizes="(max-width: 760px) 100vw, 68vw" /></TreatmentReveal> : showReview ? <TreatmentReveal mode="zoom" className={`${styles.mechanismVisual} ${styles.mechanismPlaceholder}`}>
              <p>[일러스트] 피부 단면 · 표면 쿨링 + 진피층 가열 <ReviewMark /></p>
            </TreatmentReveal> : null}
          </div>
        </section>
      </TreatmentReveal> : null}

      {scenes ? <TreatmentLayersScroll scene={scenes.layers} title={<SplitTitle text={scenes.layers.title} />} /> : null}
      {sceneCards?.items.length ? <TreatmentMotionCards scene={sceneCards} title={<SplitTitle text={sceneCards.title} />} /> : null}
      {scenes ? (
        <TreatmentFaceScroll
          title={<>{headingName},<br /><b>어떤 분께 맞을까요?</b></>}
          image={scenes.face.image}
          position={scenes.face.position}
          reach={scenes.face.reach}
          note={scenes.face.note}
          items={scenes.face.items}
          lights={scenes.face.lights.map((light, index) => <TreatmentFaceLightArt key={index} light={light} index={index} photo={scenes.face.image.src} />)}
          defs={<TreatmentFaceLightDefs />}
        />
      ) : null}

      {device?.effectorTips ? <TreatmentEffectorTips title={<SplitTitle text={device.effectorTips.title} />} tips={device.effectorTips} /> : null}

      {device?.compare?.figures?.length && compareRows.length ? (
        <TreatmentCompareFigures
          title={<>다른 리프팅 장비와<br /><b>무엇이 다른가요?</b></>}
          columns={device.compare.columns}
          figures={device.compare.figures}
          rows={compareRows}
          layers={device.compare.layers}
          highlight={device.compare.highlightColumn}
          label={device.compare.caption}
          link={device.compare.columnLink}
        />
      ) : device?.compare && compareRows.length ? <TreatmentReveal className={styles.section}>
        <section className={styles.sectionRow} aria-labelledby="compare-title">
          <SectionHeading eyebrow="COMPARE" title={<>다른 리프팅 장비와<br /><b>무엇이 다른가요?</b></>} />
          <div id="compare-title">
            <CompareTable treatment={device} />
            {device.compare.columnLink ? <Link className={styles.textLink} href={device.compare.columnLink.href}>{device.compare.columnLink.label}</Link> : null}
          </div>
        </section>
      </TreatmentReveal> : null}

      {device?.suits?.items.length ? <section className={`${story.story} ${story.fit}`} aria-labelledby="suits-title">
        <div className={story.wrap}>
          <div className={story.fh}>
            <p className={story.label}>WHO IT SUITS</p>
            <h2 className={story.title} id="suits-title">{treatment.name},<br /><b>어떤 분께 맞을까요?</b></h2>
          </div>
          <TreatmentSuitsList items={device.suits.items} />
        </div>
      </section> : null}

      {hollow?.beforeAlternatives ? hollowSection : null}

      {device?.alternatives?.cards.length ? <section className={`${story.story} ${story.oth}`} aria-labelledby="alternatives-title">
        <div className={story.wrap}>
          <h2 className={story.title} id="alternatives-title">이런 고민이라면,<br /><b>다른 시술이 맞습니다</b></h2>
          <div className={story.og}>
            {device.alternatives.cards.map((card) => {
              const href = treatmentPageHref(card.slug);
              const inner = <>
                <Image className={story.ocBg} src={card.background} alt="" fill sizes="(max-width: 760px) calc(100vw - 40px), 420px" />
                <p><Lines text={card.text} /></p>
                <b>{card.name}{href ? <i aria-hidden="true">→</i> : null}</b>
                <Image className={story.ocDevice} src={card.device.src} alt={card.device.alt} width={card.device.width} height={card.device.height} sizes="(max-width: 760px) 26vw, 100px" />
              </>;
              const className = `${story.oc} ${card.tone === "dark" ? story.dk : ""}`;
              const style = { "--b": card.color } as CSSProperties;
              return href
                ? <Link key={card.slug} className={className} style={style} href={href}>{inner}</Link>
                : <div key={card.slug} className={className} style={style}>{inner}</div>;
            })}
          </div>
          <div className={story.oe}>
            <p>{device.alternatives.note}<br /><b>{device.alternatives.noteStrong}</b></p>
            {device.alternatives.columnLink ? <Link href={device.alternatives.columnLink.href}>{device.alternatives.columnLink.label}</Link> : null}
          </div>
        </div>
      </section> : null}

      {treatment.kind === "injection" ? <InjectionSections treatment={treatment} /> : null}

      {device?.depthTips ? <TreatmentDepthTips tips={device.depthTips} /> : null}

      {device && shots ? (
        <TreatmentShotsScroll shots={shots} title={<SplitTitle text={shots.title} />}>
          <div className={`${story.wrap} ${story.gw}`}>
            {genuineList}
            {shots.link ? <Link className={`${story.more} ${story.shm}`} href={shots.link.href}>{shots.link.label}</Link> : null}
            <p className={story.cr}>{shots.noteMobileLineEnd && shots.note.includes(`${shots.noteMobileLineEnd} `)
              ? <>{shots.note.slice(0, shots.note.indexOf(shots.noteMobileLineEnd) + shots.noteMobileLineEnd.length)}<br className={story.mb} /> {shots.note.slice(shots.note.indexOf(shots.noteMobileLineEnd) + shots.noteMobileLineEnd.length + 1)}</>
              : shots.note}</p>
          </div>
        </TreatmentShotsScroll>
      ) : null}

      {together ? (
        <TreatmentTogetherScroll together={together} title={<SplitTitle text={together.title} />}>
          <div className={`${story.wrap} ${story.gw}`}>
            {genuineList}
            <p className={story.cr}>{together.note}</p>
          </div>
        </TreatmentTogetherScroll>
      ) : null}

      {hollow?.beforeAlternatives ? null : hollowSection}

      {device && handpieceTips?.zoom ? (
        <TreatmentTipZoom title={<>하나의 핸드피스,<br /><b>부위에 맞춘 정품 팁</b></>} intro={handpieceTips.intro} zoom={handpieceTips.zoom}>
          {genuine.length || handpieceTips.imageCredit || tipNote ? <div className={`${story.wrap} ${story.gw}`}>
            {genuineList}
            {handpieceTips.imageCredit || tipNote ? <p className={story.cr}>{tipNote}{tipNote && handpieceTips.imageCredit ? " · " : null}{handpieceTips.imageCredit}</p> : null}
          </div> : null}
        </TreatmentTipZoom>
      ) : device && showDeviceDark ? <section className={`${styles.deviceSection}${scrollTips?.length ? ` ${styles.scrollTipSection}` : ""}`} aria-labelledby="device-title">
        <span className={styles.genuineBackdrop} aria-hidden="true">GENUINE</span>
        <div className={styles.deviceInner}>
          <div className={styles.deviceHeader}>
            <p className={styles.darkEyebrow}>HANDPIECE · TIPS</p>
            <h2 id="device-title">{handpieceTips ? <>하나의 핸드피스,<br /><b>부위에 맞춘 정품 팁</b></> : <>정품 장비와,<br /><b>확인 절차</b></>}</h2>
            {scrollTips?.length ? <p className={styles.deviceIntro}>핸드피스는 그대로,<br />부위에 따라 크기가 다른 일회용 정품 팁만 바꿔 끼웁니다.</p> : handpieceTips ? <p className={styles.deviceIntro}>써마지FLX는 핸드피스 하나로 얼굴부터 바디까지 시술하고,<br />부위에 따라 크기가 다른 일회용 팁을 끼워 사용합니다.</p> : null}
          </div>
          {scrollTips?.length ? (
            <TreatmentTipScroll name={device.name} tips={scrollTips} note={tipNote || handpieceTips?.imageCredit ? (
              <p className={styles.tipScrollNote}>{tipNote}{tipNote && handpieceTips?.imageCredit ? " · " : null}{handpieceTips?.imageCredit}</p>
            ) : undefined} />
          ) : handpieceTips ? <div className={styles.handpieceLayout}>
            <TreatmentReveal mode="clip" className={styles.handpieceFeature}>
              <div className={styles.handpieceGlow}>{handpieceTips.handpiece.src ? <Image src={handpieceTips.handpiece.src} alt={handpieceTips.handpiece.alt} width={230} height={355} /> : null}</div>
              <h3>{handpieceTips.handpiece.title}</h3><p><Lines text={handpieceTips.handpiece.desc} /></p>
            </TreatmentReveal>
            <div className={styles.tipGrid}>{handpieceTips.tips.map((tip, index) => <TreatmentReveal mode="clip" delay={index * .08} className={styles.tipCard} key={`${tip.name}-${tip.size}`}>
              <div>{tip.src ? <Image src={tip.src} alt={`${device.name} ${tip.name} ${tip.size}`} width={210} height={190} /> : null}</div><h3>{tip.name}</h3><b>{tip.size}</b><p>{tip.area}</p>
            </TreatmentReveal>)}</div>
          </div> : null}
          {!scrollTips?.length && tipNote ? <p className={styles.deviceNote}>{tipNote}</p> : null}
          {genuine.length ? <div className={styles.genuineGrid}>{genuine.map(({ item, index }) => <article key={item.title}><small>{genuineLabel(item, index)}</small><h3>{item.title}</h3><p>{cleanReviewText(item.desc)}</p>{item.needsReview ? <ReviewMark dark /> : null}</article>)}</div> : null}
        </div>
      </section> : null}

      <section className={`${story.story} ${story.pr}${scenes ? ` ${scene.scProcess}` : ""}`} aria-labelledby="process-title">
        <div className={story.wrap}>
          <div>
            <p className={story.label}>PROCESS</p>
            <h2 className={story.title} id="process-title">시술은<br /><b>어떻게 진행되나요?</b></h2>
          </div>
          <div>
            {showReview || !treatment.totalTime.needsReview ? <p className={story.totalTime}>전체 소요 시간 <ReviewValue item={treatment.totalTime} /></p> : null}
            <ol>{treatment.process.map((step) => <li className={step.step === 1 || step.step === 4 ? story.k : undefined} key={step.step}><small>{String(step.step).padStart(2, "0")}</small><b>{step.title}</b></li>)}</ol>
          </div>
        </div>
      </section>

      {showPainResult && treatment.painResult ? <TreatmentReveal className={`${styles.section} ${styles.softSection}`}>
        <section className={styles.sectionRow} aria-labelledby="pain-title">
          <SectionHeading eyebrow="PAIN · RESULT" title={storyLayout ? <>통증과 효과는<br /><b>어떤가요?</b></> : <>가장 많이<br /><b>묻는 두 가지</b></>} />
          <div className={styles.painGrid} id="pain-title">
            {visiblePain ? <article><h3><Lines text={treatment.painResult.pain.label} /></h3><p><ReviewValue item={treatment.painResult.pain} /></p></article> : null}
            {visibleResult ? <article><h3><Lines text={treatment.painResult.result.label} /></h3><p><ReviewValue item={treatment.painResult.result} /></p></article> : null}
          </div>
        </section>
      </TreatmentReveal> : null}

      <section className={`${story.story} ${story.pm}${treatment.promise.layout === "photo-left" ? ` ${scene.scPromise}` : ""}`} style={{ "--pm-overlay": treatment.promise.overlay, "--pm-mpos": treatment.promise.mobilePosition } as CSSProperties} aria-labelledby="promise-title" data-switcher-hide="">
        {treatment.promise.backgroundImage ? (
          <div className={story.pmPhoto}>
            <Image src={treatment.promise.backgroundImage} alt={treatment.promise.backgroundAlt ?? ""} fill sizes="100vw" loading="lazy" />
          </div>
        ) : null}
        <div className={story.wrap}>
          <i className={story.qm} aria-hidden="true">“</i>
          <h2 className={story.title} id="promise-title"><PromiseQuote text={treatment.promise.quote} /></h2>
          <p className={story.sg}>{treatment.promise.signature}</p>
          <ul>{treatment.promise.items.map((item, index) => <li key={item}><small>PROMISE {String(index + 1).padStart(2, "0")}</small><p><Lines text={item} spaced={treatment.promise.layout === "photo-left"} /></p></li>)}</ul>
        </div>
      </section>

      {showCare && treatment.care ? <TreatmentReveal className={`${styles.section} ${styles.softSection}`}>
        <section className={styles.sectionRow} aria-labelledby="care-title">
          <SectionHeading eyebrow="BEFORE · AFTER" title={<>시술 전후,<br /><b>무엇을 지켜야 하나요?</b></>} />
          <div className={styles.careGrid} id="care-title">
            <div><h3>시술 전</h3><ul className={styles.dotList}>{treatment.care.before.map((item, index) => <li key={`${item}-${index}`}>{cleanReviewText(item)}{treatment.care?.needsReview ? <ReviewMark /> : null}</li>)}</ul></div>
            <div><h3>시술 후</h3><ul className={styles.dotList}>{treatment.care.after.map((item, index) => <li key={`${item}-${index}`}>{cleanReviewText(item)}{treatment.care?.needsReview ? <ReviewMark /> : null}</li>)}</ul></div>
          </div>
        </section>
      </TreatmentReveal> : null}

      {visibleFaqs.length ? <section className={`${story.story} ${story.fq}${scenes ? ` ${scene.scFaq}` : ""}`} aria-labelledby="faq-title">
        <div className={story.wrap}>
          <div>
            <p className={story.label}>FAQ</p>
            <h2 className={story.title} id="faq-title">{headingName},<br /><b>{storyLayout ? "무엇을 자주 묻나요?" : "자주 묻는 질문"}</b></h2>
          </div>
          <VisibleFaqs faqs={visibleFaqs} />
        </div>
      </section> : null}

      {(relatedColumn || treatment.relatedConcerns.length) ? <section className={`${story.story} ${story.rl}`} aria-label="관련 칼럼 · 관련 고민">
        <div className={story.wrap}>
          {relatedColumn ? <Link className={story.rc} href={`/column/${relatedColumn.slug}`}>
            <span className={story.rcImage}><Image src={treatment.relatedColumnImage ?? "/uploads/glory-column-editorial-campaign-01.png"} alt="글로리의원 원장 칼럼 대표 이미지" fill sizes="(max-width: 760px) calc(100vw - 40px), 250px" /></span>
            <span><small>RELATED COLUMN</small><b>{splitTitle(relatedColumn.title).map((part, index) => <Fragment key={part}>{index ? <br /> : null}{part}</Fragment>)}</b><i>칼럼 읽기 →</i></span>
          </Link> : <span />}
          {treatment.relatedConcerns.length ? <div className={story.rn}><small>RELATED CONCERN</small>{treatment.relatedConcerns.map((item) => <Link href={item.href} key={item.label}>{item.label} →</Link>)}</div> : null}
        </div>
      </section> : null}

      <TreatmentMoreRow items={categoryTreatments} current={treatment.slug} name={categoryName} nameEn={category?.nameEn ?? treatment.category} />

      <div data-switcher-hide="">
        <ConsultBand content={content} titleId="home.consult.title" />
        <SiteFooter content={content} />
      </div>
    </main>
    </>
  );
}
