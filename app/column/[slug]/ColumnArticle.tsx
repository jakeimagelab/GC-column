import { type RelatedColumn } from "@/lib/column-display";
import { ColumnDetailMotion } from "@/components/motion/ColumnDetailMotion";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import type { Column, ColumnFigureImage } from "@/content/types";
import type { ReaderQuestion } from "@/content/question-types";
import type { SiteContent } from "@/content/site-content-types";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleProgress } from "@/components/ArticleProgress";
import { ArticleToc, type TocItem } from "@/components/ArticleToc";
import { ColumnFooter } from "@/components/ColumnFooter";
import { ColumnHomeLink } from "@/components/ColumnHomeLink";
import { DevEditorMount } from "@/components/DevEditorMount";
import { FaqList, type FaqListItem, type FaqEditor } from "@/components/FaqList";
import { ImageSlot } from "@/components/ImageSlot";
import { JsonLd } from "@/components/JsonLd";
import { LayerDiagram } from "@/components/LayerDiagram";
import { ColumnSentenceText, HighlightedParagraph, InlineRichText } from "@/components/motion/HighlightedText";
import { MotionGroup } from "@/components/motion/MotionGroup";
import { QuestionForm } from "@/components/QuestionForm";
import { ShareButtons } from "@/components/ShareButtons";
import { getImage, getText, textEditProps } from "@/content/site-content-types";
import { SITE_URL } from "@/content/site";
import { getCategory, getTreatment } from "@/content/treatments";
import { getColumnCardCover, getColumnCover } from "@/lib/column-cover";
import { articleGraph, columnShareImage } from "@/lib/seo";
import { ColumnFigure } from "@/components/ColumnFigure";
import { doctorExperienceYears, columnTrustChips } from "@/lib/clinicProfile";
import { confirmedKeySentences, isColumnParagraph, isColumnQuote, columnQuoteText, resolveInlineFigure, normalizedSentence } from "@/lib/columnWebzine";
import styles from "./page.module.css";

function detailDate(value: string) { return value.slice(0, 10).replace(/-/g, "."); }

function coverTitleLines(title: string) {
  let depth = 0;
  for (let index = 0; index < title.length; index++) {
    const character = title[index];
    if (/[（(\[{]/.test(character)) depth++;
    if (/[）)\]}]/.test(character)) depth = Math.max(0, depth - 1);
    if (!depth && /[,，]/.test(character) && title.slice(index + 1).trim()) {
      return [title.slice(0, index + 1), title.slice(index + 1)];
    }
  }
  return [title];
}

export type FigureLocation = { sectionIndex: number; bodyIndex?: number; attached?: boolean };

function pointColor(name: string) {
  if (name.includes("세르프")) return "#e2897e";
  if (name.includes("써마지")) return "#4a2878";
  if (name.includes("울쎄라")) return "#f2c12e";
  return "#8c7b6b";
}

function panelParts(value: string) {
  const [eyebrow, ...title] = value.split("/");
  return { eyebrow: eyebrow.trim(), title: title.join("/").trim() };
}

function relatedColor(slug: string, fallback?: string) {
  return slug === "thermage-flx" ? "#9c7fc8" : fallback ?? "#8c7b6b";
}

function isReviewOnly(value: string) {
  return value.includes("[원장 확인]");
}

function visibleReviewText(value: string, showReview: boolean) {
  return showReview ? value : value.replace(/\s*\[(?:원장 확인|광고 검토)\]/g, "").trim();
}

export type ColumnEditorFieldKind = "text" | "plain" | "date" | "imageCaption" | "subheading" | "quote";
export type ColumnArticleEditor = {
  field: (path: string, value: string, placeholder: string, kind?: ColumnEditorFieldKind) => ReactNode;
  lines: (path: string, values: string[], placeholder: string) => ReactNode;
  faq: FaqEditor;
  sectionControls: (index: number) => ReactNode;
  imageWarning: (path: string) => ReactNode;
  coachmark?: ReactNode;
  addSections: () => ReactNode;
  insertionBar: (sectionIndex: number, bodyIndex: number) => ReactNode;
  figure: (location: FigureLocation, figure: ColumnFigureImage, number: number) => ReactNode;
  body: (path: string, start: number, paragraphs: string[], placeholder: string) => ReactNode;
};

type ColumnArticleProps = {
  column: Column;
  content: SiteContent;
  readerQuestions?: ReaderQuestion[];
  relatedColumns?: RelatedColumn[];
  showReview?: boolean;
  mode?: "public" | "preview";
  editor?: ColumnArticleEditor;
};

export function ColumnArticle({
  column, content, readerQuestions = [], relatedColumns = [], showReview = false, mode = "public", editor,
}: ColumnArticleProps) {
  const category = getCategory(column.categorySlug);
  if (!category) notFound();
  const usesLegacyBodyMarkup = Boolean(column.legacyUrl);
  const pageUrl = `${SITE_URL}/column/${column.slug}`;
  const primaryTreatment = column.primaryTreatment ? getTreatment(column.primaryTreatment) : undefined;
  const relatedTreatments = column.treatmentSlugs.flatMap((treatmentSlug) => {
    const treatment = getTreatment(treatmentSlug);
    return treatment ? [treatment] : [];
  });
  const hasJudgement = Boolean(editor || column.judgement.recommend.length > 0 || column.judgement.notRecommend.length > 0);
  const hasPrecautions = Boolean(editor || column.precautions.length > 0);
  const keys = confirmedKeySentences(column);
  const tocItems: TocItem[] = [
    ...(column.shortAnswer || keys.length ? [{ id: "ans", label: column.shortAnswer?.title.replace(/\n/g, " ") || "핵심 답변" }] : []),
    { id: "a30", label: "핵심 요약" },
    ...column.sections.flatMap((section) => section.kind === "image"
      ? []
      : [{ id: section.id, label: `${section.no} ${section.heading.replace(/\n/g, " ")}` }]),
    ...(hasJudgement ? [{ id: "judgement", label: getText(content, "column.detail.judgement.title") }] : []),
    ...(hasPrecautions ? [{ id: "precautions", label: getText(content, "column.detail.precautions.title") }] : []),
    { id: "qa", label: column.faqTitle ?? "자주 묻는 질문" },
  ];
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
  const articleStyle = {
    "--brand": primaryTreatment?.brandColor ?? "#8c7b6b",
    "--brand-strong": column.primaryTreatment === "xerf" ? "#e2897e" : primaryTreatment?.brandColor ?? "#8c7b6b",
    "--brand-label": column.primaryTreatment === "xerf" ? "#c8665c" : primaryTreatment?.brandColor ?? "#8c7b6b",
    "--brand-soft-head": column.primaryTreatment === "xerf" ? "#fce3df" : "#eee3d8",
    "--brand-soft": column.primaryTreatment === "xerf" ? "#fdf0ee" : "#f2ede6",
    "--brand-highlight": column.primaryTreatment === "xerf" ? "#fbd5cf" : "#eee3d8",
    "--article-overlay": column.heroOverlay ?? "linear-gradient(90deg, rgba(58,48,40,.97) 0%, rgba(58,48,40,.88) 38%, rgba(58,48,40,.45) 70%, rgba(58,48,40,.3) 100%)",
  } as CSSProperties;
  const years = doctorExperienceYears(content);
  const trustChips = columnTrustChips(content);
  const recommendPanel = panelParts(getText(content, "column.detail.judgement.recommend"));
  const consultPanel = panelParts(getText(content, "column.detail.judgement.consult"));
  const relatedConsultText = getText(content, "column.detail.related.consult");
  const relatedConsultBreak = relatedConsultText.indexOf("대표원장이");
  const relatedConsultLead = relatedConsultBreak >= 0 ? relatedConsultText.slice(0, relatedConsultBreak).trim() : relatedConsultText;
  const relatedConsultRest = relatedConsultBreak >= 0 ? relatedConsultText.slice(relatedConsultBreak).trim() : "";
  const figureNumbers = new Map<string, number>();
  let figureCount = 0;
  column.sections.forEach((section, sectionIndex) => {
    if (section.kind === "image") {
      figureNumbers.set(`${sectionIndex}`, ++figureCount);
      return;
    }
    section.body.forEach((paragraph, bodyIndex) => {
      if (resolveInlineFigure(section, paragraph)) figureNumbers.set(`${sectionIndex}-${bodyIndex}`, ++figureCount);
    });
    if (section.figure) figureNumbers.set(`${sectionIndex}-figure`, ++figureCount);
  });

  const shortAnswer = column.shortAnswer || editor || keys.length ? (
    <section className={styles.shortAnswer} id="ans">
      <span>{column.shortAnswer?.eyebrow ?? "핵심 답변"}</span>
      {editor || column.shortAnswer?.title ? <h2 data-detail-reveal="up">{editor ? editor.field("shortAnswer.title", column.shortAnswer?.title ?? "", "핵심 답변 제목을 입력하세요.", "plain") : <span className={keys.includes(normalizedSentence(column.shortAnswer?.title ?? "")) ? "key" : undefined}>{column.shortAnswer?.title}</span>}</h2> : null}
      {editor ? <p>{editor.body("shortAnswer.body", 0, column.shortAnswer?.body ?? [], "핵심 답변을 입력하세요.")}</p>
        : column.shortAnswer?.body.map((paragraph, index) => <HighlightedParagraph key={index} value={paragraph} showReview={showReview} sentenceLines keySentences={keys} />)}
      {keys.length ? <ul className={styles.keySentences}>{keys.map((sentence) => <li key={sentence}><span className="key">{sentence}</span></li>)}</ul> : null}
      {editor ? <small>{editor.field("shortAnswer.note", column.shortAnswer?.note ?? "", "보충 설명 입력 (선택)")}</small>
        : column.shortAnswer?.note ? <small>{column.shortAnswer.note}</small> : null}
    </section>
  ) : null;

  return (
    <main className={styles.page} style={articleStyle} data-column-detail-page data-column-slug={column.slug} data-column-reader={editor ? undefined : ""}>
      <ColumnHomeLink content={content} overlay />
      {editor ? null : <ColumnDetailMotion />}
      <ArticleProgress />
      {structured ? <JsonLd value={structured} /> : null}
      <ArticleToc items={tocItems.filter((item) => item.id !== "qa" || faqItems.length > 0)} title={getText(content, "column.detail.toc.eyebrow")} mobileBar />

      <header className={styles.articleCover} data-detail-hero>
        <div className={styles.articleCoverMedia} data-webzine-cover>
          <Image src={getColumnCover(column)} alt={column.ogImageAlt || column.title} fill sizes="100vw" preload />
        </div>
        <div className={styles.articleCoverInner} data-webzine-header>
          <nav className={styles.breadcrumb} aria-label="현재 위치" data-detail-entry="breadcrumb">
            <Link href="/column">원장 칼럼</Link><span>·</span><Link href={`/column/category/${category.slug}`}>{category.name}</Link>
          </nav>
          <h1>{editor ? editor.field("title", column.title, "질문형 제목을 입력하세요.", "plain") : coverTitleLines(column.title).map((line, index) => (
            <span key={index} className={styles.heroTitleLine}><span data-detail-entry={`title-${index + 1}`}>{line}</span></span>
          ))}</h1>
          <div className={styles.bylineRow} data-detail-entry="byline">
            <div className={styles.byline}>
              <ImageSlot className={styles.avatar} label="" alt={getImage(content, "home.doctor.photo").alt} image={getImage(content, "home.doctor.photo")} sizes="52px" />
              <div>
                <p><b>언주역 글로리의원 이호 대표원장</b><span className={styles.bylineExperience}>(피부미용진료 {years}년)이</span> 직접 답했습니다</p>
                <small className={styles.dateLine}>
                  {column.publishedAt ? <>작성 <time dateTime={column.publishedAt}>{detailDate(column.publishedAt)}</time></> : null}
                  {column.updatedAt && column.updatedAt !== column.publishedAt ? <> · 업데이트 <time dateTime={column.updatedAt}>{detailDate(column.updatedAt)}</time></> : null}
                  {column.publishedAt || column.updatedAt ? " · " : ""}{column.readMinutes}분 읽기
                  {editor ? <> · 감수일 {editor.field("reviewedAt", column.reviewedAt ?? "", "감수일을 입력하세요.", "date")}</> : null}
                </small>
              </div>
            </div>
          </div>
          <div className={styles.trustChips}>{trustChips.map((chip) => <span key={chip}>{chip}</span>)}</div>
        </div>
      </header>

      <div className={styles.bodyLayout}>
        {!editor ? (
          <aside className={styles.tocRail}>
            <div className={styles.tocSticky}>
              <ArticleToc items={tocItems.filter((item) => item.id !== "qa" || faqItems.length > 0)} title={getText(content, "column.detail.toc.eyebrow")} />
            </div>
          </aside>
        ) : null}
        <article className={styles.article} data-article-body>
          {editor?.coachmark}
          {shortAnswer}
          <nav className={styles.depthNav} aria-label={getText(content, "column.detail.depthLabel")}>
            <span>{getText(content, "column.detail.depthLabel")}</span>
            <div>
              <a className={styles.depthActive} href="#a30">30초 · 핵심 답</a>
              <a href={`#${tocItems.find((item) => item.id === "difference")?.id ?? column.sections.find((section) => section.kind !== "image")?.id ?? "a30"}`}>3분 · 차이와 기준</a>
              <a href={`#${tocItems.find((item) => item.id === "xerf-alone")?.id ?? (hasJudgement ? "judgement" : tocItems.filter((item) => item.id !== "qa").at(-1)?.id ?? "a30")}`}>전체 · 원장 판단</a>
            </div>
          </nav>

          <section className={`${styles.quickAnswer} ${column.video?.src || showReview ? styles.quickAnswerWithMedia : ""}`} id="a30" data-detail-reveal="up">
            {column.video?.src ? (
              <div className={styles.videoColumn}>
                <video controls poster={column.video.poster} preload="metadata"><source src={column.video.src} /></video>
                <details><summary {...textEditProps("column.detail.transcript")}>{getText(content, "column.detail.transcript")}</summary><p>{column.video.transcript}</p></details>
              </div>
            ) : showReview ? (
              <div className={`${styles.videoColumn} ${styles.videoPlaceholder}`} aria-label="30초 원장 답변 영상 촬영 예정">
                <span className={styles.videoPlay} aria-hidden="true">▶</span>
                <div>
                  <small>DOCTOR&apos;S ANSWER</small>
                  <b>&quot;세르프와 써마지,<br />뭐가 다르냐면요…&quot;</b>
                  <span>[12월 촬영 · 세로 9:16 · 자막 포함]</span>
                </div>
              </div>
            ) : null}
            <div className={styles.quickCopy}>
              <span>핵심 요약 · 원장이 직접 답합니다</span>
              {editor ? <p>{editor.field("summary", column.summary, "글의 요약을 입력하세요.")}</p> : null}
              <ul className={styles.quickPoints} id="summary">
                {editor ? editor.lines("keyPoints", column.keyPoints, "핵심 요약을 입력하세요.") : column.keyPoints.map((point, index) => <li key={index}><span className={keys.includes(normalizedSentence(point)) ? "key" : undefined}><InlineRichText value={visibleReviewText(point, showReview)} showReview={showReview} desktopBreaks={usesLegacyBodyMarkup} /></span></li>)}
              </ul>
              {showReview && !column.video?.src ? <details className={styles.mobileTranscript}><summary>{getText(content, "column.detail.transcript")} <b>＋</b></summary></details> : null}
            </div>
          </section>


          {!editor ? <details className={styles.webzineToc}><summary>{getText(content, "column.detail.toc.eyebrow")}</summary><ArticleToc items={tocItems.filter((item) => item.id !== "qa" || faqItems.length > 0)} title={getText(content, "column.detail.toc.eyebrow")} /></details> : null}
          <div className={styles.sections} id={editor ? "editor-sections" : undefined}>
            {column.sections.map((section, sectionIndex) => {
              if (section.kind === "image") {
                return (
                  <div className={styles.imageOnlyObserver} key={`${section.src}-${sectionIndex}`} data-admin-section={editor ? sectionIndex : undefined} data-detail-reveal-observer>
                    {editor ? editor.figure({ sectionIndex }, section, figureNumbers.get(`${sectionIndex}`) ?? 1) : <ColumnFigure figure={section} number={figureNumbers.get(`${sectionIndex}`) ?? 1} />}

                  </div>
                );
              }
              const fieldPath = `sections.${sectionIndex}`;
              const numberedSectionIndex = column.sections
                .slice(0, sectionIndex)
                .filter((candidate) => candidate.kind !== "image").length;
              const eyebrow = content[`column.detail.section.${numberedSectionIndex}.eyebrow`];
              const visibleBody = section.body
                .map((paragraph, bodyIndex) => ({ paragraph, bodyIndex }))
                .filter(({ paragraph }) => editor || showReview || !isReviewOnly(paragraph));
              if (editor && (!section.body.length || !isColumnParagraph(section.body[section.body.length - 1]))) {
                visibleBody.push({ paragraph: "", bodyIndex: section.body.length });
              }
              return (
                <section className={styles.articleSection} id={section.id} key={section.id} data-admin-section={editor ? sectionIndex : undefined} data-detail-reveal="section">
                  {editor?.sectionControls(sectionIndex)}
                  <div className={styles.sectionMarker}>
                    <span>{section.no}</span>
                    <b>{section.en ?? (eyebrow && "type" in eyebrow && eyebrow.type === "text" ? eyebrow.value : "CONTENTS")}</b>
                  </div>
                  <h2>{editor ? editor.field(`sections.${sectionIndex}.heading`, section.heading, "소제목을 입력하세요.", "plain") : section.heading}</h2>
                  {editor && section.lead !== undefined ? <p><strong>{editor.field(`sections.${sectionIndex}.lead`, section.lead, "도입 문장을 입력하세요.")}</strong></p> : null}
                  {!editor && section.lead && !isColumnParagraph(visibleBody[0]?.paragraph ?? "") ? <HighlightedParagraph value="" lead={section.lead} showReview={showReview} sentenceLines keySentences={keys} /> : null}
                  {editor?.insertionBar(sectionIndex, 0)}
                  {visibleBody.length
                    ? visibleBody.map(({ paragraph, bodyIndex }, visibleIndex) => {
                      const value = editor ? paragraph : visibleReviewText(paragraph, showReview);
                      if (editor && isColumnParagraph(paragraph)) {
                        if (visibleIndex > 0 && isColumnParagraph(visibleBody[visibleIndex - 1].paragraph)) return null;
                        const remaining = visibleBody.slice(visibleIndex);
                        const boundary = remaining.findIndex(({ paragraph }) => !isColumnParagraph(paragraph));
                        const group = (boundary === -1 ? remaining : remaining.slice(0, boundary)).map(({ paragraph }) => paragraph);
                        const nextIndex = bodyIndex + group.length;
                        return <Fragment key={`${section.id}-body-${bodyIndex}`}>
                          <div className={styles.webzineParagraph}>{editor.body(`${fieldPath}.body`, bodyIndex, group, "본문을 입력하세요.")}</div>
                          {nextIndex <= section.body.length ? editor.insertionBar(sectionIndex, nextIndex) : null}
                        </Fragment>;
                      }
                      const subheading = value.match(/^###\s+([\s\S]+)$/);
                      if (subheading) {
                        return <Fragment key={`${section.id}-body-${bodyIndex}`}><h3 className={styles.legacySubheading}>{editor
                          ? editor.field(`sections.${sectionIndex}.body.${bodyIndex}`, paragraph, "소제목을 입력하세요.", "subheading")
                          : <InlineRichText value={subheading[1]} showReview={showReview} desktopBreaks />}</h3>{editor?.insertionBar(sectionIndex, bodyIndex + 1)}</Fragment>;
                      }
                      const figure = resolveInlineFigure(section, value);
                      const item = figure
                        ? <div className={styles.legacyFigureObserver} data-detail-reveal-observer>
                            {editor ? editor.figure({ sectionIndex, bodyIndex }, figure, figureNumbers.get(`${sectionIndex}-${bodyIndex}`) ?? 1) : <ColumnFigure figure={figure} number={figureNumbers.get(`${sectionIndex}-${bodyIndex}`) ?? 1} />}
                          </div>
                        : isColumnQuote(value)
                          ? <blockquote className={styles.pullQuote}>{editor ? editor.field(`${fieldPath}.body.${bodyIndex}`, value, "인용문을 입력하세요.", "quote") : <ColumnSentenceText value={columnQuoteText(value)} keys={keys} showReview={showReview} lineBlocks={false} />}</blockquote>
                          : <HighlightedParagraph value={value} lead={bodyIndex === visibleBody[0]?.bodyIndex ? section.lead : undefined} showReview={showReview} sentenceLines keySentences={keys} />;
                      return <Fragment key={`${section.id}-body-${bodyIndex}`}>{item}{editor && bodyIndex < section.body.length ? editor.insertionBar(sectionIndex, bodyIndex + 1) : null}</Fragment>;

                    })
                    : section.lead ? <HighlightedParagraph value="" lead={section.lead} showReview={showReview} sentenceLines keySentences={keys} /> : null}

                  {sectionIndex === 0 && showReview && column.reviewNotes ? (
                    <details className={styles.reviewNotes}>
                      <summary>{column.reviewNotes.label}</summary>
                      <ul>{column.reviewNotes.lines.map((line) => <li key={line}>{line}</li>)}</ul>
                    </details>
                  ) : null}

                  {section.figure?.kind === "layers" ? <div className={styles.figureMotion} data-detail-reveal="figure"><LayerDiagram caption={`그림 ${figureNumbers.get(`${sectionIndex}-figure`) ?? 1}. ${section.figure.caption}`} showReview={showReview && section.figure.needsReview} />{editor?.field(`${fieldPath}.figure.caption`, section.figure.caption, "도해 캡션을 입력하세요.", "plain")}</div> : null}

                  {section.figure?.kind === "image" ? (editor ? editor.figure({ sectionIndex, attached: true }, section.figure, figureNumbers.get(`${sectionIndex}-figure`) ?? 1)
                    : <ColumnFigure figure={section.figure} number={figureNumbers.get(`${sectionIndex}-figure`) ?? 1} />) : null}

                  {section.table ? (
                    <div className={`${styles.tableViewport} ${styles.wide}`} data-detail-reveal="table">
                      <span className={styles.tableHint} {...textEditProps("column.detail.table.scrollHint")}>{getText(content, "column.detail.table.scrollHint")}</span>
                      <div className={styles.tableScroll}>
                        <table>
                          <caption>{editor ? editor.field(`${fieldPath}.table.caption`, section.table.caption ?? "", "표 설명을 입력하세요.", "plain") : section.table.caption ?? section.heading}</caption>
                          <thead><tr>{section.table.head.map((cell, index) => <th className={cell.includes(primaryTreatment?.name ?? "__") ? styles.primaryCell : ""} key={editor ? index : cell} scope="col">{index > 0 ? <i style={{ background: pointColor(cell) }} /> : null}{editor ? editor.field(`${fieldPath}.table.head.${index}`, cell, "표 제목을 입력하세요.", "plain") : cell}</th>)}</tr></thead>
                          <tbody>{section.table.rows.map((row, rowIndex) => <tr key={editor ? rowIndex : row.join("-")}>{row.map((cell, index) => {
                            const value = editor ? editor.field(`${fieldPath}.table.rows.${rowIndex}.${index}`, cell, "표 내용을 입력하세요.", "plain") : cell;
                            return index === 0 ? <th key={editor ? index : cell} scope="row">{value}</th>
                              : <td className={section.table?.head[index]?.includes(primaryTreatment?.name ?? "__") ? styles.primaryCell : ""} key={editor ? index : `${cell}-${index}`}>{value}</td>;
                          })}</tr>)}</tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}

                  {section.callout ? (
                    <aside className={styles.callout} data-detail-reveal="up">
                      <span>{editor ? editor.field(`${fieldPath}.callout.eyebrow`, section.callout.eyebrow, "강조문 라벨을 입력하세요.", "plain") : section.callout.eyebrow}</span>
                      <h3>{editor ? editor.field(`${fieldPath}.callout.title`, section.callout.title, "강조문 제목을 입력하세요.", "plain") : section.callout.title}</h3>
                      <p>{editor ? editor.field(`${fieldPath}.callout.body`, section.callout.body, "강조문을 입력하세요.") : <InlineRichText value={visibleReviewText(section.callout.body, showReview)} showReview={showReview} />}</p>
                    </aside>
                  ) : null}

                  {section.twoCol ? (
                    <div className={styles.twoCol} data-detail-reveal="up">
                      {section.twoCol.items.map((item, index) => (
                        <article key={editor ? index : item.eyebrow}>
                          <span>{editor ? editor.field(`${fieldPath}.twoCol.items.${index}.eyebrow`, item.eyebrow, "비교 항목 라벨을 입력하세요.", "plain") : item.eyebrow}</span>
                          <h3>{editor ? editor.field(`${fieldPath}.twoCol.items.${index}.title`, item.title, "비교 항목 제목을 입력하세요.", "plain") : item.title}</h3>
                          <p>{editor ? editor.field(`${fieldPath}.twoCol.items.${index}.body`, item.body, "비교 내용을 입력하세요.") : <InlineRichText value={visibleReviewText(item.body, showReview)} showReview={showReview} />}</p>
                        </article>
                      ))}
                    </div>
                  ) : null}
                </section>
              );
            })}
            {editor?.addSections()}
          </div>

          {hasJudgement ? (
            <section className={styles.judgement} id="judgement" data-detail-reveal="section">
              <div className={styles.sectionMarker}><span>03</span><b {...textEditProps("column.detail.judgement.eyebrow")}>{getText(content, "column.detail.judgement.eyebrow")}</b></div>
              <h2 {...textEditProps("column.detail.judgement.title")}>{getText(content, "column.detail.judgement.title")}</h2>
              <div className={styles.judgementGrid}>
                <div><b {...textEditProps("column.detail.judgement.recommend")}>{recommendPanel.eyebrow}</b><h3>{recommendPanel.title}</h3><ul>{editor ? editor.lines("judgement.recommend", column.judgement.recommend, "권장 대상을 입력하세요.") : column.judgement.recommend.map((item) => <li key={item}>{item}</li>)}</ul></div>
                <div><b {...textEditProps("column.detail.judgement.consult")}>{consultPanel.eyebrow}</b><h3>{consultPanel.title}</h3><ul>{editor ? editor.lines("judgement.notRecommend", column.judgement.notRecommend, "상담이 필요한 경우를 입력하세요.") : column.judgement.notRecommend.map((item) => <li key={item}>{item}</li>)}</ul></div>
              </div>
            </section>
          ) : null}

          {hasPrecautions ? (
            <section className={styles.precautions} id="precautions" data-detail-reveal="section">
              <div className={styles.sectionMarker}><span>04</span><b {...textEditProps("column.detail.precautions.eyebrow")}>{getText(content, "column.detail.precautions.eyebrow")}</b></div>
              <h2 {...textEditProps("column.detail.precautions.title")}>{editor ? "시술 전후 주의사항" : getText(content, "column.detail.precautions.title")}</h2>
              <ul>{editor ? editor.lines("precautions", column.precautions, "주의사항을 입력하세요.") : column.precautions.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>
          ) : null}

          <details className={styles.shareDisclosure} id="share-actions">
            <summary>공유·저장</summary>
            <ShareButtons content={content} title={column.title} summary={column.summary} url={pageUrl} image={new URL(columnShareImage(column) || `${pageUrl}/opengraph-image`, SITE_URL).href} kakaoKey={process.env.NEXT_PUBLIC_KAKAO_JS_KEY ?? ""} />
          </details>
          <Link className={styles.columnListButton} href="/column/all">
            <span aria-hidden="true">←</span> 전체 칼럼 보기
          </Link>
        </article>


      </div>

      {faqItems.length || editor ? (
        <section className={styles.faqBand} id="qa" aria-labelledby="detail-faq-heading" data-detail-reveal="faq">
          <div className={`${styles.lowerWrap} ${styles.faqBandInner}`}>
            <header><div><span {...textEditProps("column.detail.faq.eyebrow")}>{getText(content, "column.detail.faq.eyebrow")}</span><h2 id="detail-faq-heading">{column.faqTitle ?? getText(content, "column.detail.faq.title")}</h2></div><b className={styles.faqMeta} {...textEditProps("column.detail.faq.meta")}>{getText(content, "column.detail.faq.meta")}</b></header>
            <FaqList items={editor ? column.faqs : faqItems} edit={editor?.faq} variant="article" firstOpen answerLabel={getText(content, "column.detail.faq.answerLabel")} showReview={showReview} desktopBreaks={usesLegacyBodyMarkup} />
          </div>
        </section>
      ) : null}

      {relatedColumns.length ? (
        <section className={`${styles.lowerWrap} ${styles.readNext}`} aria-labelledby="read-next-title" data-detail-reveal="up">
          <header className={styles.lowerHeading}>
            <div><span>READ NEXT</span><h2 id="read-next-title">함께 읽으면 좋은 글</h2></div>
            <Link className={styles.moreLink} href="/column/all">칼럼 전체 보기 →</Link>
          </header>
          <div className={styles.readNextGrid}>
            {relatedColumns.map((item) => (
              <Link href={`/column/${item.slug}`} key={item.slug}>
                <span className={styles.readNextImage}><Image src={getColumnCardCover(item)} alt="" fill sizes="(max-width: 760px) 240px, (max-width: 1240px) 30vw, 374px" /></span>
                <span>{getCategory(item.categorySlug)?.name}</span>
                <b>{item.title}</b>
                <small>{item.readMinutes}분 읽기</small>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className={styles.visitPrep} data-detail-reveal="visit" data-detail-parallax="120">
        <div className={styles.visitBackdrop} aria-hidden="true">
          <Image src={getImage(content, "home.gallery.lounge").src || "/uploads/glory-gallery-overview.webp"} alt="" fill sizes="100vw" />
        </div>
        <div className={styles.lowerWrap}>
          <header className={`${styles.lowerHeading} ${styles.visitHeading}`}><div><span {...textEditProps("column.detail.visit.eyebrow")}>{getText(content, "column.detail.visit.eyebrow")}</span><h2 {...textEditProps("column.detail.visit.title")}>{getText(content, "column.detail.visit.title")}</h2></div></header>
          <MotionGroup className={styles.visitGrid} scrollWorldLayer="counter">
            {[0, 1, 2].map((index) => <div key={index} data-motion-item><span>{String(index + 1).padStart(2, "0")}</span><p {...textEditProps(`column.detail.visit.${index}`)}>{getText(content, `column.detail.visit.${index}`)}</p></div>)}
          </MotionGroup>
        </div>
      </section>

      <section className={`${styles.lowerWrap} ${styles.authorSection}`} data-detail-reveal="up">
        <div className={styles.authorBox}>
          <ImageSlot className={styles.authorPhoto} label="" alt={getImage(content, "home.doctor.photo").alt} image={getImage(content, "home.doctor.photo")} sizes="88px" />
          <div className={styles.authorCopy}>
            <div className={styles.authorHeading}>
              <span {...textEditProps("column.detail.author.eyebrow")}>{getText(content, "column.detail.author.eyebrow")}</span>
              <h2 {...textEditProps("column.detail.author.title")}>{getText(content, "column.detail.author.title")}</h2>
            </div>
            <div className={styles.authorBio}>
              <p className={styles.authorIdentity}><strong>언주역 피부과 글로리의원 대표원장 이호입니다.</strong></p>
              {editor || column.authorGreeting ? <p className={styles.authorGreeting}>{editor ? editor.field("authorGreeting", column.authorGreeting ?? "", "원장 인사를 입력하세요.") : column.authorGreeting}</p> : null}
              <p className={styles.desktopCareer} {...textEditProps("column.detail.author.career")}>피부미용진료 {years}년 경력 · {getText(content, "column.detail.author.career")}</p>
            </div>
          </div>
          <Link className={styles.moreLink} href="/doctor/lee-ho" {...textEditProps("column.detail.author.action")}>{getText(content, "column.detail.author.action")}</Link>
        </div>
      </section>

      <section className={`${styles.lowerWrap} ${styles.articleQuestionForm}`} id="ask-doctor">
        <details id="ask-doctor-mobile">
          <summary className={styles.questionBox}>
            <span><span {...textEditProps("home.latest.ctaLine1")}>{getText(content, "home.latest.ctaLine1")}</span><br /><strong {...textEditProps("home.latest.ctaLine2")}>{getText(content, "home.latest.ctaLine2")}</strong></span>
            <span className={styles.questionBoxAction} {...textEditProps("home.latest.ctaButton")}>{getText(content, "home.latest.ctaButton")}</span>
          </summary>
          <QuestionForm content={content} columnSlug={column.slug} idSuffix="article" headingTag="p" />
        </details>
      </section>

      <section className={styles.relatedBand} data-detail-reveal="up">
        <div className={`${styles.lowerWrap} ${styles.relatedInner}`}>
          <div>
            <span {...textEditProps("column.detail.related.eyebrow")}>{getText(content, "column.detail.related.eyebrow")}</span>
            <h2 {...textEditProps("column.detail.related.title")}>{getText(content, "column.detail.related.title")}</h2>
            <div className={styles.relatedChips}>{relatedTreatments.map((treatment) => { const color = relatedColor(treatment.slug, treatment.brandColor); return <Link href={treatment.detailPath} key={treatment.slug} style={{ borderColor: color }}><i style={{ background: color }} />{treatment.name} →</Link>; })}</div>
          </div>
          <div className={styles.relatedConsult}><p {...textEditProps("column.detail.related.consult")}><span>{relatedConsultLead}</span>{relatedConsultRest ? <><br className={styles.mobileConsultBreak} /><span className={styles.desktopConsultSpace}> </span><span>{relatedConsultRest}</span></> : null}</p><div className={styles.relatedActions}><a href={"https://pf.kakao.com/_xkRRPG"} target="_blank" rel="noopener noreferrer">{getText(content, "column.consult.kakao")}</a><a href="tel:0269587525">02-6958-7525</a></div></div>
        </div>
      </section>

      <ColumnFooter content={content} legal={getText(content, "column.detail.legal")} />
      {mode === "public" ? <DevEditorMount page="column" content={content} /> : null}
    </main>
  );
}
