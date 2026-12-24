import { type RelatedColumn } from "@/lib/column-display";
import { ColumnDetailMotion } from "@/components/motion/ColumnDetailMotion";
import type { Column } from "@/content/types";
import type { ReaderQuestion } from "@/content/question-types";
import type { SiteContent } from "@/content/site-content-types";
import { notFound } from "next/navigation";
import { ColumnFloatingVideo } from "@/components/ColumnFloatingVideo";
import { ColumnFooter } from "@/components/ColumnFooter";
import { ColumnHomeLink } from "@/components/ColumnHomeLink";
import { ColumnScrollNav, type TocItem } from "@/components/ColumnScrollNav";
import { ColumnVideoHero } from "@/components/ColumnVideoHero";
import { DevEditorMount } from "@/components/DevEditorMount";
import { FaqList, type FaqListItem } from "@/components/FaqList";
import { HomeQuestionDialog } from "@/components/HomeQuestionDialog";
import { JsonLd } from "@/components/JsonLd";
import { getText, textEditProps } from "@/content/site-content-types";
import { SITE_URL } from "@/content/site";
import { getCategory, getTreatment } from "@/content/treatments";
import { getColumnCover } from "@/lib/column-cover";
import { articleGraph } from "@/lib/seo";
import { doctorExperienceYears, columnTrustChips } from "@/lib/clinicProfile";
import { confirmedKeySentences } from "@/lib/columnWebzine";
import { columnToEditorDoc } from "@/lib/columnEditorDoc";
import { columnArticleStyle } from "@/lib/columnArticleStyle";
import { columnMyeongjo } from "@/app/fonts";
import styles from "./page.module.css";
import { ColumnBody, ColumnHero, type ColumnDocumentContext } from "./ColumnDocument";
import { ColumnEnding } from "./ColumnEnding";

function detailDate(value: string) { return value.slice(0, 10).replace(/-/g, "."); }

// Treatment names picked out in the short answer's conclusion. Columns alias
// full equipment names ("써마지FLX") down to these short names in body text.
export const KNOWN_TREATMENT_NAMES = ["세르프", "써마지", "울쎄라"];

function panelParts(value: string) {
  const [eyebrow, ...title] = value.split("/");
  return { eyebrow: eyebrow.trim(), title: title.join("/").trim() };
}

type ColumnArticleProps = {
  column: Column;
  content: SiteContent;
  readerQuestions?: ReaderQuestion[];
  relatedColumns?: RelatedColumn[];
  showReview?: boolean;
  mode?: "public" | "preview";
};

export function ColumnArticle({
  column, content, readerQuestions = [], relatedColumns = [], showReview = false, mode = "public",
}: ColumnArticleProps) {
  const category = getCategory(column.categorySlug);
  if (!category) notFound();
  const pageUrl = `${SITE_URL}/column/${column.slug}`;
  const primaryTreatment = column.primaryTreatment ? getTreatment(column.primaryTreatment) : undefined;
  const relatedTreatments = column.treatmentSlugs.flatMap((treatmentSlug) => {
    const treatment = getTreatment(treatmentSlug);
    return treatment ? [treatment] : [];
  });
  const recommendedCases = column.judgement.recommend.filter((value) => value.trim());
  const otherCases = column.judgement.notRecommend.filter((value) => value.trim());
  const precautions = column.precautions.filter((value) => value.trim());
  const hasJudgement = Boolean(recommendedCases.length || otherCases.length);
  const hasPrecautions = Boolean(precautions.length);
  const keys = confirmedKeySentences(column);
  const hasShortAnswer = Boolean(keys.length || column.shortAnswer?.title?.trim() || column.shortAnswer?.body?.some((value) => value.trim()) || column.shortAnswer?.note?.trim());
  const hasSummary = column.keyPoints.some((point) => point.trim()) || showReview;
  const lastSectionNo = column.sections.filter((section) => section.kind !== "image").length;
  const tocItems: TocItem[] = [
    ...(hasShortAnswer ? [{ id: "ans", label: column.shortAnswer?.title?.replace(/\n/g, " ") || "핵심 답변" }] : []),
    ...(hasSummary ? [{ id: "a30", label: "핵심 요약" }] : []),
    ...column.sections.flatMap((section) => section.kind === "image"
      ? []
      : [{ id: section.id, label: `${section.no} ${section.heading.replace(/\n/g, " ")}` }]),
    ...(hasJudgement ? [{ id: "judgement", label: getText(content, "column.detail.judgement.title") }] : []),
    ...(hasPrecautions ? [{ id: "precautions", label: getText(content, "column.detail.precautions.title") }] : []),
    { id: "qa", label: column.faqTitle ?? "자주 묻는 질문" },
  ];
  // The CONTENTS box lists only numbered sections (not the short answer,
  // the summary or the FAQ); the scroll nav keeps the full list.
  const contentsItems = tocItems.filter((item) => !["ans", "a30", "qa"].includes(item.id));
  const rawFaqItems: FaqListItem[] = [
    ...column.faqs.flatMap((faq, index) => faq.a.trim() && (showReview || (!faq.needsReview && !faq.a.includes('[원장 확인]'))) ? [{ ...faq, id: `faq-${index + 1}` }] : []),
    ...readerQuestions.flatMap((question) => question.answer ? [{ q: question.question, a: question.answer, id: `reader-${question.id}` }] : []),
  ];
  const seenQuestions = new Set<string>();
  const faqItems = rawFaqItems.filter((item) => {
    const normalized = item.q.replace(/\s+/g, "").replace(/[?？]/g, "");
    if (seenQuestions.has(normalized)) return false;
    seenQuestions.add(normalized);
    return true;
  });
  const structured = mode === "public" ? articleGraph(content, column, category.name, readerQuestions) : undefined;
  const articleStyle = columnArticleStyle(column);
  const dateSegments = [
    column.publishedAt ? <>작성 <time dateTime={column.publishedAt}>{detailDate(column.publishedAt)}</time></> : null,
    column.updatedAt && column.updatedAt !== column.publishedAt ? <>업데이트 <time dateTime={column.updatedAt}>{detailDate(column.updatedAt)}</time></> : null,
    <>{column.readMinutes}분 읽기</>,
  ].filter((segment) => segment !== null);
  const recommendPanel = panelParts(getText(content, "column.detail.judgement.recommend"));
  const consultPanel = panelParts(getText(content, "column.detail.judgement.consult"));
  const answerVideo = column.video?.src ? (
    <ColumnVideoHero src={column.video.src} poster={column.video.poster} title={column.video.title}
      transcript={column.video.transcript} duration={column.video.duration} kicker={`DOCTOR'S ANSWER${column.video.duration ? ` · ${column.video.duration}` : ""}`} />
  ) : undefined;
  // The editor document is the article: the editor canvas draws the same one.
  const doc = columnToEditorDoc(column);
  const context: ColumnDocumentContext = {
    column, content, categoryEn: category.nameEn, years: doctorExperienceYears(content), trustChips: columnTrustChips(content), keys,
    verdictNames: relatedTreatments.flatMap((treatment) => KNOWN_TREATMENT_NAMES.filter((name) => treatment.name.includes(name))),
    primaryTreatmentName: primaryTreatment?.name, tableHint: getText(content, "column.detail.table.scrollHint"), showReview,
    cover: getColumnCover(column), coverAlt: column.ogImageAlt || column.title, dateSegments, answerVideo, contents: contentsItems,
  };
  const closing = hasJudgement || hasPrecautions ? (
    <div className={styles.bodyLayout} data-editor-chunk="closing">
      <article className={styles.article}>
        {hasJudgement ? (
          <section className={styles.judgement} id="judgement" data-detail-reveal="section">
            <div className={styles.sectionMarker}><span data-section-number>{String(lastSectionNo + 1).padStart(2, "0")}</span><b {...textEditProps("column.detail.judgement.eyebrow")}>{getText(content, "column.detail.judgement.eyebrow")}</b></div>
            <h2 {...textEditProps("column.detail.judgement.title")}>{getText(content, "column.detail.judgement.title")}</h2>
            <div className={styles.judgementGrid}>
              {recommendedCases.length ? <div><b {...textEditProps("column.detail.judgement.recommend")}>{recommendPanel.eyebrow}</b><h3>{recommendPanel.title}</h3><ul>{recommendedCases.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
              {otherCases.length ? <div><b {...textEditProps("column.detail.judgement.consult")}>{consultPanel.eyebrow}</b><h3>{consultPanel.title}</h3><ul>{otherCases.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
            </div>
          </section>
        ) : null}
        {hasPrecautions ? (
          <section className={styles.precautions} id="precautions" data-detail-reveal="section">
            <div className={styles.sectionMarker}><span data-section-number>{String(lastSectionNo + (hasJudgement ? 2 : 1)).padStart(2, "0")}</span><b {...textEditProps("column.detail.precautions.eyebrow")}>{getText(content, "column.detail.precautions.eyebrow")}</b></div>
            <h2 {...textEditProps("column.detail.precautions.title")}>{getText(content, "column.detail.precautions.title")}</h2>
            <ul>{precautions.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        ) : null}
      </article>
    </div>
  ) : null;

  return (
    <main className={`${styles.page} ${columnMyeongjo.variable}`} style={articleStyle} data-column-detail-page data-column-slug={column.slug} data-column-reader="">
      <ColumnHomeLink content={content} />
      <ColumnDetailMotion />
      {column.video?.src ? <ColumnFloatingVideo poster={column.video.poster} duration={column.video.duration} /> : null}
      {structured ? <JsonLd value={structured} /> : null}
      {/* Hero: the cover photo fills the full width behind the title block. */}
      <ColumnHero doc={doc} context={context} />

      {tocItems.length ? (
        <ColumnScrollNav
          tocItems={tocItems.filter((item) => item.id !== "qa" || faqItems.length > 0)}
          sectionIds={column.sections.flatMap((section) => section.kind === "image" ? [] : [section.id])}
          askLabel={getText(content, "home.latest.ctaButton")}
          logoTop={getText(content, "column.cover.titleTop")}
          logoBottom={getText(content, "column.cover.titleBottom")}
        />
      ) : null}

      <ColumnBody doc={doc} context={context} closing={closing} />

      {faqItems.length ? (
        <section className={styles.faqBand} id="qa" aria-labelledby="detail-faq-heading">
          <div className={`${styles.lowerWrap} ${styles.faqBandInner}`}>
            <header><div><span {...textEditProps("column.detail.faq.eyebrow")}>{getText(content, "column.detail.faq.eyebrow")}</span><h2 id="detail-faq-heading">{column.faqTitle ?? getText(content, "column.detail.faq.title")}</h2></div><b className={styles.faqMeta} {...textEditProps("column.detail.faq.meta")}>{getText(content, "column.detail.faq.meta")}</b></header>
            <FaqList items={faqItems} variant="article" firstOpen answerLabel={getText(content, "column.detail.faq.answerLabel")} showReview={showReview} />
          </div>
        </section>
      ) : null}

      <ColumnEnding column={column} content={content} relatedColumns={relatedColumns} relatedTreatments={relatedTreatments} pageUrl={pageUrl} />

      <ColumnFooter content={content} legal={getText(content, "column.detail.legal")} />
      <HomeQuestionDialog content={content} columnSlug={column.slug} />
      {mode === "public" ? <DevEditorMount page="column" content={content} /> : null}
    </main>
  );
}
