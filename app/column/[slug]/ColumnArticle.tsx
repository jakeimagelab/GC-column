import { type RelatedColumn } from "@/lib/column-display";
import { ColumnDetailMotion } from "@/components/motion/ColumnDetailMotion";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import type { Column, ColumnFigureImage } from "@/content/types";
import type { ReaderQuestion } from "@/content/question-types";
import type { SiteContent } from "@/content/site-content-types";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ColumnFloatingVideo } from "@/components/ColumnFloatingVideo";
import { ColumnFooter } from "@/components/ColumnFooter";
import { ColumnHomeLink } from "@/components/ColumnHomeLink";
import { ColumnMobileBar } from "@/components/ColumnMobileBar";
import { ColumnScrollNav, type TocItem } from "@/components/ColumnScrollNav";
import { ColumnVideoHero } from "@/components/ColumnVideoHero";
import { DevEditorMount } from "@/components/DevEditorMount";
import { FaqList, type FaqListItem, type FaqEditor } from "@/components/FaqList";
import { ColumnTextStyle } from "@/components/ColumnTextStyle";
import { HomeQuestionDialog } from "@/components/HomeQuestionDialog";
import { ImageSlot } from "@/components/ImageSlot";
import { JsonLd } from "@/components/JsonLd";
import { LayerDiagram } from "@/components/LayerDiagram";
import { ColumnSentenceText, HighlightedParagraph, InlineRichText } from "@/components/motion/HighlightedText";
import { QuestionForm } from "@/components/QuestionForm";
import { ShareButtons } from "@/components/ShareButtons";
import { getImage, getText, textEditProps } from "@/content/site-content-types";
import { SITE_URL } from "@/content/site";
import { getCategory, getTreatment } from "@/content/treatments";
import { getColumnCardCover, getColumnCover } from "@/lib/column-cover";
import { articleGraph, columnShareImage } from "@/lib/seo";
import { ColumnFigure } from "@/components/ColumnFigure";
import { doctorExperienceYears, columnTrustChips } from "@/lib/clinicProfile";
import { confirmedKeySentences, isColumnParagraph, isColumnQuote, columnQuoteText, resolveInlineFigure, normalizedSentence, firstSectionHighlight } from "@/lib/columnWebzine";
import { columnMyeongjo } from "@/app/fonts";
import styles from "./page.module.css";
import { retainedEditorDoc, columnToEditorDoc } from "@/lib/columnEditorDoc";
import { titleLines } from "@/lib/titleLines";
import { EditedInline, EditedSectionBlocks, hasRichMarks, hasAnyMarks } from "./EditedColumnBlocks";

function detailDate(value: string) { return value.slice(0, 10).replace(/-/g, "."); }

// Each phrase line starts on its own line; inside it, the text can only wrap
// between nowrap chunks (see lib/titleLines.ts), never leaving one word alone.
function TitleLines({ text, entry, keyClass }: { text: string; entry?: boolean; keyClass?: string }) {
  return (
    <span className={styles.titleLines}>
      {titleLines(text).map((line, index) => (
        <Fragment key={index}>
          <span className={styles.titleLine} data-detail-entry={entry ? `title-${index + 1}` : undefined}>
            <span className={keyClass}>
              {line.chunks.map((chunk, chunkIndex) => <Fragment key={chunkIndex}><span className={styles.titleChunk}>{chunk.text}</span>{chunk.sep}</Fragment>)}
            </span>
          </span>
          {line.sep}
        </Fragment>
      ))}
    </span>
  );
}

export type FigureLocation = { sectionIndex: number; bodyIndex?: number; attached?: boolean };

function pointColor(name: string) {
  if (name.includes("세르프")) return "#e2897e";
  if (name.includes("써마지")) return "#4a2878";
  if (name.includes("울쎄라")) return "#f2c12e";
  return "#8c7b6b";
}

const KNOWN_TREATMENT_NAMES = ["세르프", "써마지", "울쎄라"];

// The short answer's conclusion sentence renders in serif with only the
// treatment names picked out in the accent color - names are matched
// against this repo's existing short-name convention (see pointColor above)
// since columns alias full equipment names ("써마지FLX") down to these in
// body text, so matching getTreatment().name verbatim would miss them.
function verdictParts(text: string, names: string[]): ReactNode[] {
  const flat = text.replace(/\n+/g, " ");
  const unique = [...new Set(names)].sort((a, b) => b.length - a.length);
  if (!unique.length) return [flat];
  const pattern = new RegExp(`(${unique.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");
  return flat.split(pattern).map((part, index) => unique.includes(part) ? <em key={index}>{part}</em> : part);
}

function panelParts(value: string) {
  const [eyebrow, ...title] = value.split("/");
  return { eyebrow: eyebrow.trim(), title: title.join("/").trim() };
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
  const pageUrl = `${SITE_URL}/column/${column.slug}`;
  const primaryTreatment = column.primaryTreatment ? getTreatment(column.primaryTreatment) : undefined;
  const relatedTreatments = column.treatmentSlugs.flatMap((treatmentSlug) => {
    const treatment = getTreatment(treatmentSlug);
    return treatment ? [treatment] : [];
  });
  const recommendedCases = column.judgement.recommend.filter((value) => value.trim());
  const otherCases = column.judgement.notRecommend.filter((value) => value.trim());
  const precautions = column.precautions.filter((value) => value.trim());
  const hasJudgement = Boolean(editor || recommendedCases.length || otherCases.length);
  const hasPrecautions = Boolean(editor || precautions.length);
  const keys = confirmedKeySentences(column);
  const hasShortAnswer = Boolean(editor || keys.length || column.shortAnswer?.title?.trim() || column.shortAnswer?.body?.some((value) => value.trim()) || column.shortAnswer?.note?.trim());
  const hasSummary = Boolean(editor || column.keyPoints.some((point) => point.trim()) || column.video?.src || showReview);
  const summaryPoints = column.keyPoints.filter((point) => point.trim());
  const summaryGroups = summaryPoints.length <= 3 ? summaryPoints.map((point) => [point]) : [[summaryPoints[0]], [summaryPoints[1]], summaryPoints.slice(2)];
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
  const articleStyle = {
    "--brand": primaryTreatment?.brandColor ?? "#8c7b6b",
    "--brand-strong": column.primaryTreatment === "xerf" ? "#e2897e" : primaryTreatment?.brandColor ?? "#8c7b6b",
    "--brand-label": column.primaryTreatment === "xerf" ? "#c8665c" : primaryTreatment?.brandColor ?? "#8c7b6b",
    "--brand-soft-head": column.primaryTreatment === "xerf" ? "#fce3df" : "#eee3d8",
    "--brand-soft": column.primaryTreatment === "xerf" ? "#fdf0ee" : "#f2ede6",
    "--brand-highlight": column.primaryTreatment === "xerf" ? "#fbd5cf" : "#eee3d8",
  } as CSSProperties;
  const years = doctorExperienceYears(content);
  const dateSegments = [
    column.publishedAt ? <>작성 <time dateTime={column.publishedAt}>{detailDate(column.publishedAt)}</time></> : null,
    column.updatedAt && column.updatedAt !== column.publishedAt ? <>업데이트 <time dateTime={column.updatedAt}>{detailDate(column.updatedAt)}</time></> : null,
    <>{column.readMinutes}분 읽기</>,
  ].filter((segment) => segment !== null);
  const trustChips = columnTrustChips(content);
  // "글로리의원 대표원장" is already the author box title, so the career line
  // shows only school and former clinics.
  const careerItems = getText(content, "column.detail.author.career").split("·").map((item) => item.trim()).filter((item) => item && !item.includes("대표원장"));
  const careerSchools = careerItems.filter((item) => !item.startsWith("前"));
  const careerFormer = careerItems.filter((item) => item.startsWith("前"));
  const careerFormerPairs = careerFormer.flatMap((item, index) => index % 2 ? [] : [careerFormer.slice(index, index + 2)]);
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

  const richDoc = editor ? undefined : retainedEditorDoc(column);
  const richTitle = richDoc?.content?.find(node => node.type === "columnTitle");
  const richSummary = richDoc?.content?.find(node => node.type === "summaryBox")?.content;
  const richAnswer = richDoc?.content?.find(node => node.type === "shortAnswerBox");
  const richAnswerTitle = richAnswer?.content?.find(node => node.type === "shortAnswerTitle");
  const richAnswerNote = richAnswer?.content?.find(node => node.type === "answerNote");
  const richAnswerParagraphs = richAnswer?.content?.filter(node => node.type === "paragraph");
  const richSections = new Map(richDoc?.content?.filter(node => node.type === "columnSection").map(node => [node.attrs?.meta?.id, node.content ?? []]));
  const canonicalSections = new Map(columnToEditorDoc({ ...column, editorDoc: undefined }).content?.filter(node => node.type === "columnSection").map(node => [node.attrs?.meta?.id, node.content ?? []]));
  const docFigures = new Map<object, number>();
  let docFigureCount = 0;
  for (const node of richDoc?.content ?? []) {
    if (node.type === "columnFigure") docFigures.set(node, ++docFigureCount);
    else for (const block of node.content ?? []) if (block.type === "columnFigure") docFigures.set(block, ++docFigureCount);
  }
  const shortAnswerBody = column.shortAnswer?.body ?? [];
  const answerHighlight = firstSectionHighlight(shortAnswerBody, keys);
  const answerTitleKey = !answerHighlight && keys.includes(normalizedSentence(column.shortAnswer?.title ?? ""));
  const lastAnswerIndex = shortAnswerBody.reduce((lastIndex, paragraph, index) => paragraph.trim() ? index : lastIndex, -1);
  const verdictNames = relatedTreatments.flatMap((treatment) => KNOWN_TREATMENT_NAMES.filter((name) => treatment.name.includes(name)));
  const shortAnswer = hasShortAnswer ? (
    <section className={styles.shortAnswer} id="ans">
      <span>{column.shortAnswer?.eyebrow ?? "핵심 답변"}</span>
      {editor || column.shortAnswer?.title ? <h2>{editor ? editor.field("shortAnswer.title", column.shortAnswer?.title ?? "", "핵심 답변 제목을 입력하세요.", "plain") : <ColumnTextStyle typography={column.shortAnswer?.titleStyle}>{richAnswerTitle && hasAnyMarks(richAnswerTitle) ? <span className={answerTitleKey ? "key" : undefined}><EditedInline node={richAnswerTitle}/></span> : <TitleLines text={column.shortAnswer?.title ?? ""} keyClass={answerTitleKey ? "key" : undefined} />}</ColumnTextStyle>}</h2> : null}
      {editor ? <div className={styles.webzineParagraph}>{editor.body("shortAnswer.body", 0, column.shortAnswer?.body ?? [], "핵심 답변을 입력하세요.")}</div>
        : shortAnswerBody.map((paragraph, index) => {
          if (!paragraph.trim()) return null;
          const rich = richAnswerParagraphs?.[index];
          if (rich && hasRichMarks(rich)) return <p key={index}><ColumnTextStyle typography={column.shortAnswer?.bodyStyles?.[index] ?? undefined}><EditedInline node={rich}/></ColumnTextStyle></p>;
          if (index === lastAnswerIndex && answerHighlight?.index !== index) {
            return <p key={index} className={styles.verdict}><ColumnTextStyle typography={column.shortAnswer?.bodyStyles?.[index] ?? undefined}>{verdictParts(paragraph, verdictNames)}</ColumnTextStyle></p>;
          }
          return <HighlightedParagraph key={index} value={paragraph} showReview={showReview} sentenceLines reader boldKeys={keys} typography={column.shortAnswer?.bodyStyles?.[index] ?? undefined} keySentences={answerHighlight?.index === index ? [answerHighlight.sentence] : []} />;
        })}
      {keys.length ? <ul className={styles.keySentences}>{keys.map((sentence, index) => <li key={sentence}>{!answerHighlight && !answerTitleKey && index === 0 ? <span className="key">{sentence}</span> : <strong>{sentence}</strong>}</li>)}</ul> : null}
      {editor ? <small>{editor.field("shortAnswer.note", column.shortAnswer?.note ?? "", "보충 설명 입력 (선택)")}</small>
        : column.shortAnswer?.note ? <small>{richAnswerNote && hasRichMarks(richAnswerNote) ? <EditedInline node={richAnswerNote}/> : column.shortAnswer.note}</small> : null}
    </section>
  ) : null;
  const answerVideo = !editor && column.video?.src ? (
    <ColumnVideoHero src={column.video.src} poster={column.video.poster} title={column.video.title}
      transcript={column.video.transcript} duration={column.video.duration} kicker={`DOCTOR'S ANSWER${column.video.duration ? ` · ${column.video.duration}` : ""}`} />
  ) : null;

  return (
    <main className={`${styles.page} ${columnMyeongjo.variable}`} style={articleStyle} data-column-detail-page data-column-slug={column.slug} data-column-reader={editor ? undefined : ""}>
      {editor ? null : <ColumnHomeLink content={content} />}
      {editor ? null : <ColumnDetailMotion />}
      {editor || !column.video?.src ? null : <ColumnFloatingVideo poster={column.video.poster} duration={column.video.duration} />}
      {editor ? null : <ColumnMobileBar kakaoHref="https://pf.kakao.com/_xkRRPG" />}
      {structured ? <JsonLd value={structured} /> : null}
      {/* Hero: the cover photo fills the full width behind the title block. */}
      <header className={styles.articleCover} data-detail-hero>
        <figure className={styles.coverBanner} data-webzine-cover>
          <Image src={getColumnCover(column)} alt={column.ogImageAlt || column.title} fill sizes="100vw" preload />
        </figure>
        <div className={styles.articleCoverInner} data-webzine-header>
          <div className={styles.titleBox}>
            <div className={styles.issueLine} data-detail-entry="breadcrumb">
              <span>{category.nameEn}</span><span aria-hidden="true">·</span><span>{column.readMinutes} MIN READ</span>
            </div>
            <h1>{editor ? editor.field("title", column.title, "질문형 제목을 입력하세요.", "plain") : <ColumnTextStyle typography={column.titleStyle}>{richTitle && hasAnyMarks(richTitle) ? <EditedInline node={richTitle}/> : <TitleLines text={column.title} entry />}</ColumnTextStyle>}</h1>
            <div className={styles.bylineRow} data-detail-entry="byline">
              <div className={styles.byline}>
                <ImageSlot className={styles.avatar} label="" alt={getImage(content, "home.doctor.photo").alt} image={getImage(content, "home.doctor.photo")} sizes="52px" />
                <div>
                  <p><b>언주역 글로리의원 이호 대표원장</b><span className={styles.bylineExperience}>(피부미용진료 {years}년)이</span> 직접 답했습니다</p>
                  <small className={styles.dateLine}>
                    {/* Each item stays on one line; a narrow screen wraps only after a "·". */}
                    {dateSegments.map((segment, index) => (
                      <Fragment key={index}><span className={styles.dateSegment}>{segment}{index < dateSegments.length - 1 ? " ·" : null}</span>{index < dateSegments.length - 1 ? " " : null}</Fragment>
                    ))}
                    {editor ? <> · 감수일 {editor.field("reviewedAt", column.reviewedAt ?? "", "감수일을 입력하세요.", "date")}</> : null}
                  </small>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {!editor && tocItems.length ? (
        <ColumnScrollNav
          tocItems={tocItems.filter((item) => item.id !== "qa" || faqItems.length > 0)}
          sectionIds={column.sections.flatMap((section) => section.kind === "image" ? [] : [section.id])}
          askLabel={getText(content, "home.latest.ctaButton")}
          logoTop={getText(content, "column.cover.titleTop")}
          logoBottom={getText(content, "column.cover.titleBottom")}
        />
      ) : null}

      <div className={styles.bodyLayout}>
        <article className={styles.article} data-article-body>
          {editor?.coachmark}
          {/* Trust chips, then the short answer with the vertical video beside it
              (video first when stacked on narrow screens). Without a video the
              short answer stays in the 680px reading column. */}
          {trustChips.length || shortAnswer || answerVideo ? (
            <div className={styles.answerLead} data-answer-layout={shortAnswer && answerVideo ? "split" : "single"}>
              {trustChips.length ? <div className={styles.trustChips}>{trustChips.map((chip) => <span key={chip}>{chip}</span>)}</div> : null}
              {shortAnswer || answerVideo ? (
                <div className={styles.answerRow}>
                  {shortAnswer}
                  {answerVideo ? <div className={styles.answerVideo}>{answerVideo}</div> : null}
                </div>
              ) : null}
            </div>
          ) : null}
          {hasSummary ? <section className={styles.quickAnswer} id="a30">
            <div className={styles.quickCopy}>
              <span>핵심 요약 · 원장이 직접 답합니다</span>
              {editor ? <p>{editor.field("summary", column.summary, "글의 요약을 입력하세요.")}</p> : null}
              <ul className={styles.quickPoints} id="summary">
                {editor ? editor.lines("keyPoints", column.keyPoints, "핵심 요약을 입력하세요.") : summaryGroups.map((group, index) => <li key={index}>{group.map((point, pointIndex) => <span className={pointIndex ? styles.summaryContinuation : undefined} key={pointIndex}>{(() => { const rich = richSummary?.[column.keyPoints.indexOf(point)]; return rich && hasRichMarks(rich) ? <EditedInline node={rich}/> : <InlineRichText value={visibleReviewText(point, showReview)} showReview={showReview} />; })()}</span>)}</li>)}
              </ul>
            </div>
            {!editor && contentsItems.length ? (
              <nav className={styles.contentsBox} aria-label="이 글의 목차">
                <b>CONTENTS</b>
                {contentsItems.map((item) => <a href={`#${item.id}`} key={item.id}>{item.label}</a>)}
              </nav>
            ) : null}
          </section> : null}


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
              const visibleBody = section.body
                .map((paragraph, bodyIndex) => ({ paragraph, bodyIndex }))
                .filter(({ paragraph }) => editor || showReview || !isReviewOnly(paragraph));
              if (editor && (!section.body.length || !isColumnParagraph(section.body[section.body.length - 1]))) {
                visibleBody.push({ paragraph: "", bodyIndex: section.body.length });
              }
              const lead = section.lead ? visibleReviewText(section.lead, showReview) : "";
              const emphasisValues = [lead, ...visibleBody.map(({ paragraph }) =>
                isColumnParagraph(paragraph) || isColumnQuote(paragraph) ? columnQuoteText(visibleReviewText(paragraph, showReview)) : "")];
              const selectedHighlight = firstSectionHighlight(emphasisValues, keys);
              const richBlocks = richSections.get(section.id);
              const blockOrder = (blocks: typeof richBlocks) => blocks?.map(node => `${node.type}:${node.attrs?.placement ?? ""}`).join("|");
              const richHeader = richBlocks?.find(node => node.type === "sectionHeader");
              const editedBlocks = richBlocks && (section.additionalBlocks?.length || richBlocks.some(hasRichMarks) || blockOrder(richBlocks) !== blockOrder(canonicalSections.get(section.id))) ? richBlocks : undefined;
              const highlightedKeys = (index: number) => selectedHighlight?.index === index ? [selectedHighlight.sentence] : [];
              return (
                <section className={styles.articleSection} id={section.id} key={section.id} data-admin-section={editor ? sectionIndex : undefined} data-detail-reveal="section">
                  {editor?.sectionControls(sectionIndex)}
                  <div className={styles.sectionMarker}>
                    <span data-section-number>{section.no}</span>
                    {section.en ? <b>{section.en}</b> : null}
                  </div>
                  <h2>{editor ? editor.field(`sections.${sectionIndex}.heading`, section.heading, "소제목을 입력하세요.", "plain") : <ColumnTextStyle typography={section.headingStyle}>{richHeader && hasAnyMarks(richHeader) ? <EditedInline node={richHeader}/> : section.heading}</ColumnTextStyle>}</h2>
                  {editedBlocks ? <EditedSectionBlocks blocks={editedBlocks} section={section} keys={keys} highlight={highlightedKeys} figureNumber={node => docFigures.get(node) ?? 1} showReview={showReview}/> : <>
                  {editor && section.lead !== undefined ? <p><strong>{editor.field(`sections.${sectionIndex}.lead`, section.lead, "도입 문장을 입력하세요.")}</strong></p> : null}
                  {!editor && lead ? <HighlightedParagraph value="" lead={lead} showReview={showReview} sentenceLines reader boldKeys={keys} typography={section.leadStyle} keySentences={highlightedKeys(0)} className={styles.lead} /> : null}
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
                        return <Fragment key={`${section.id}-body-${bodyIndex}`}><h3 className={styles.subheading}>{editor
                          ? editor.field(`sections.${sectionIndex}.body.${bodyIndex}`, paragraph, "소제목을 입력하세요.", "subheading")
                          : <InlineRichText value={subheading[1]} showReview={showReview} />}</h3>{editor?.insertionBar(sectionIndex, bodyIndex + 1)}</Fragment>;
                      }
                      const figure = resolveInlineFigure(section, value);
                      const item = figure
                        ? <div className={styles.inlineFigure} data-detail-reveal-observer>
                            {editor ? editor.figure({ sectionIndex, bodyIndex }, figure, figureNumbers.get(`${sectionIndex}-${bodyIndex}`) ?? 1) : <ColumnFigure figure={figure} number={figureNumbers.get(`${sectionIndex}-${bodyIndex}`) ?? 1} />}
                          </div>
                        : isColumnQuote(value)
                          ? <blockquote className={styles.pullQuote}>{editor ? editor.field(`${fieldPath}.body.${bodyIndex}`, value, "인용문을 입력하세요.", "quote") : <ColumnTextStyle typography={section.bodyStyles?.[bodyIndex] ?? undefined}><ColumnSentenceText value={columnQuoteText(value)} keys={highlightedKeys(visibleIndex + 1)} boldKeys={keys} showReview={showReview} lineBlocks={false} reader /></ColumnTextStyle>}</blockquote>
                          : <HighlightedParagraph value={value} showReview={showReview} bodyText reader boldKeys={keys} typography={section.bodyStyles?.[bodyIndex] ?? undefined} keySentences={highlightedKeys(visibleIndex + 1)} />;
                      return <Fragment key={`${section.id}-body-${bodyIndex}`}>{item}{editor && bodyIndex < section.body.length ? editor.insertionBar(sectionIndex, bodyIndex + 1) : null}</Fragment>;

                    })
                    : null}

                  {sectionIndex === 0 && showReview && column.reviewNotes ? (
                    <details className={styles.reviewNotes}>
                      <summary>{column.reviewNotes.label}</summary>
                      <ul>{column.reviewNotes.lines.map((line) => <li key={line}>{line}</li>)}</ul>
                    </details>
                  ) : null}

                  {section.figure?.kind === "layers" ? <div className={`${styles.figureMotion} ${styles.wide}`}><LayerDiagram caption={`그림 ${figureNumbers.get(`${sectionIndex}-figure`) ?? 1}. ${section.figure.caption}`} showReview={showReview && section.figure.needsReview} />{editor?.field(`${fieldPath}.figure.caption`, section.figure.caption, "도해 캡션을 입력하세요.", "plain")}</div> : null}

                  {section.figure?.kind === "image" ? (editor ? editor.figure({ sectionIndex, attached: true }, section.figure, figureNumbers.get(`${sectionIndex}-figure`) ?? 1)
                    : <ColumnFigure figure={section.figure} number={figureNumbers.get(`${sectionIndex}-figure`) ?? 1} />) : null}

                  {section.table ? (
                    <div className={styles.tableViewport}>
                      <span className={styles.tableHint} {...textEditProps("column.detail.table.scrollHint")}>{getText(content, "column.detail.table.scrollHint")}</span>
                      <div className={styles.tableScroll}>
                        <table>
                          {editor || section.table.caption ? <caption>{editor ? editor.field(`${fieldPath}.table.caption`, section.table.caption ?? "", "표 설명을 입력하세요.", "plain") : section.table.caption}</caption> : null}
                          <thead><tr>{section.table.head.map((cell, index) => <th className={cell.includes(primaryTreatment?.name ?? "__") ? styles.primaryCell : ""} key={index} scope="col">{index > 0 && cell.trim() ? <i style={{ background: pointColor(cell) }} /> : null}{editor ? editor.field(`${fieldPath}.table.head.${index}`, cell, "표 제목을 입력하세요.", "plain") : cell.trim() ? cell : "—"}</th>)}</tr></thead>
                          <tbody>{section.table.rows.map((row, rowIndex) => <tr key={rowIndex}>{Array.from({ length: Math.max(row.length, section.table?.head.length ?? 0) }, (_, index) => {
                            const cell = row[index] ?? "";
                            const value = editor && index < row.length ? editor.field(`${fieldPath}.table.rows.${rowIndex}.${index}`, cell, "표 내용을 입력하세요.", "plain") : cell.trim() ? cell : "—";
                            return index === 0 ? <th key={index} scope="row">{value}</th>
                              : <td className={section.table?.head[index]?.includes(primaryTreatment?.name ?? "__") ? styles.primaryCell : ""} key={index}>{value}</td>;
                          })}</tr>)}</tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}

                  {section.callout ? (
                    <aside className={styles.callout}>
                      <span>{editor ? editor.field(`${fieldPath}.callout.eyebrow`, section.callout.eyebrow, "강조문 라벨을 입력하세요.", "plain") : section.callout.eyebrow}</span>
                      <h3>{editor ? editor.field(`${fieldPath}.callout.title`, section.callout.title, "강조문 제목을 입력하세요.", "plain") : section.callout.title}</h3>
                      <p>{editor ? editor.field(`${fieldPath}.callout.body`, section.callout.body, "강조문을 입력하세요.") : <ColumnSentenceText value={visibleReviewText(section.callout.body, showReview)} showReview={showReview} lineBlocks={false} reader boldKeys={keys} />}</p>
                    </aside>
                  ) : null}

                  {section.twoCol ? (
                    <div className={styles.twoCol}>
                      {section.twoCol.items.map((item, index) => (
                        <article key={editor ? index : item.eyebrow}>
                          <span>{editor ? editor.field(`${fieldPath}.twoCol.items.${index}.eyebrow`, item.eyebrow, "비교 항목 라벨을 입력하세요.", "plain") : item.eyebrow}</span>
                          <h3>{editor ? editor.field(`${fieldPath}.twoCol.items.${index}.title`, item.title, "비교 항목 제목을 입력하세요.", "plain") : item.title}</h3>
                          <p>{editor ? editor.field(`${fieldPath}.twoCol.items.${index}.body`, item.body, "비교 내용을 입력하세요.") : <ColumnSentenceText value={visibleReviewText(item.body, showReview)} showReview={showReview} lineBlocks={false} reader boldKeys={keys} />}</p>
                        </article>
                      ))}
                    </div>
                  ) : null}</>}
                </section>
              );
            })}
            {editor?.addSections()}
          </div>

          {hasJudgement ? (
            <section className={styles.judgement} id="judgement" data-detail-reveal="section">
              <div className={styles.sectionMarker}><span data-section-number>{String(lastSectionNo + 1).padStart(2, "0")}</span><b {...textEditProps("column.detail.judgement.eyebrow")}>{getText(content, "column.detail.judgement.eyebrow")}</b></div>
              <h2 {...textEditProps("column.detail.judgement.title")}>{getText(content, "column.detail.judgement.title")}</h2>
              <div className={styles.judgementGrid}>
                {editor || recommendedCases.length ? <div><b {...textEditProps("column.detail.judgement.recommend")}>{recommendPanel.eyebrow}</b><h3>{recommendPanel.title}</h3><ul>{editor ? editor.lines("judgement.recommend", column.judgement.recommend, "권장 대상을 입력하세요.") : recommendedCases.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
                {editor || otherCases.length ? <div><b {...textEditProps("column.detail.judgement.consult")}>{consultPanel.eyebrow}</b><h3>{consultPanel.title}</h3><ul>{editor ? editor.lines("judgement.notRecommend", column.judgement.notRecommend, "상담이 필요한 경우를 입력하세요.") : otherCases.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
              </div>
            </section>
          ) : null}

          {hasPrecautions ? (
            <section className={styles.precautions} id="precautions" data-detail-reveal="section">
              <div className={styles.sectionMarker}><span data-section-number>{String(lastSectionNo + (hasJudgement ? 2 : 1)).padStart(2, "0")}</span><b {...textEditProps("column.detail.precautions.eyebrow")}>{getText(content, "column.detail.precautions.eyebrow")}</b></div>
              <h2 {...textEditProps("column.detail.precautions.title")}>{editor ? "시술 전후 주의사항" : getText(content, "column.detail.precautions.title")}</h2>
              <ul>{editor ? editor.lines("precautions", column.precautions, "주의사항을 입력하세요.") : precautions.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>
          ) : null}

        </article>
      </div>

      {faqItems.length || editor ? (
        <section className={styles.faqBand} id="qa" aria-labelledby="detail-faq-heading">
          <div className={`${styles.lowerWrap} ${styles.faqBandInner}`}>
            <header><div><span {...textEditProps("column.detail.faq.eyebrow")}>{getText(content, "column.detail.faq.eyebrow")}</span><h2 id="detail-faq-heading">{column.faqTitle ?? getText(content, "column.detail.faq.title")}</h2></div><b className={styles.faqMeta} {...textEditProps("column.detail.faq.meta")}>{getText(content, "column.detail.faq.meta")}</b></header>
            <FaqList items={editor ? column.faqs : faqItems} edit={editor?.faq} variant="article" firstOpen answerLabel={getText(content, "column.detail.faq.answerLabel")} showReview={showReview} />
          </div>
        </section>
      ) : null}

      {/* Ending: author + question side by side (stacked on narrow screens),
          read next, share, then the treatments in this article + consult. */}
      <section className={`${styles.lowerWrap} ${styles.authorAsk}`} data-column-block="author">
        <div className={styles.authorBlock}>
          <ImageSlot className={styles.authorPhoto} label="" alt={getImage(content, "home.doctor.photo").alt} image={getImage(content, "home.doctor.photo")} sizes="96px" />
          <div className={styles.authorText}>
            <div className={styles.authorNameRow}>
              <div className={styles.authorHeading}>
                <span {...textEditProps("column.detail.author.eyebrow")}>{getText(content, "column.detail.author.eyebrow")}</span>
                <h2 {...textEditProps("column.detail.author.title")}>{getText(content, "column.detail.author.title")}</h2>
              </div>
              <Link className={`${styles.moreLink} ${styles.profileLink}`} href="/doctor/lee-ho" {...textEditProps("column.detail.author.action")}>{getText(content, "column.detail.author.action")}</Link>
            </div>
            <p className={styles.authorIntro}>
              <span className={styles.introLine}>언주역 피부과 글로리의원</span>
              <span className={styles.introLine}><span className={styles.introPart}>대표원장이 직접 책임지고</span> <span className={styles.introPart}>1:1 상담과 시술을 진행합니다.</span></span>
            </p>
            <p className={styles.authorCareer} {...textEditProps("column.detail.author.career")}>
              <span className={styles.careerLine}>
                <span className={styles.careerItem}>피부미용진료 {years}년 경력</span>
                {careerSchools.map((item) => <Fragment key={item}><span className={styles.careerSep}> · </span><span className={styles.careerItem}>{item}</span></Fragment>)}
              </span>
              {careerFormer.length ? (
                <span className={styles.careerLine}>
                  {/* Two former clinics per line on mobile; one line on PC. */}
                  {careerFormerPairs.map((pair, pairIndex) => (
                    <Fragment key={pairIndex}>
                      {pairIndex ? <span className={styles.careerSep}>{"\u00a0· "}</span> : null}
                      <span className={styles.careerPair}>{pair.map((item, index) => <Fragment key={item}>{index ? " " : null}<span className={styles.careerItem}>{item}{index < pair.length - 1 ? "\u00a0·" : null}</span></Fragment>)}</span>
                    </Fragment>
                  ))}
                </span>
              ) : null}
            </p>
          </div>
        </div>
        <div className={styles.askBox} id="ask-doctor">
          <h3><span>읽고도 궁금한 점이</span><span>남으셨나요?</span></h3>
          <p {...textEditProps("home.latest.ctaLine2")}>{getText(content, "home.latest.ctaLine2")}</p>
          <details className={styles.askDetails} id="ask-doctor-mobile">
            <summary className={styles.askButton} {...textEditProps("home.latest.ctaButton")}>{getText(content, "home.latest.ctaButton")}</summary>
            <QuestionForm content={content} columnSlug={column.slug} idSuffix="article" headingTag="p" />
          </details>
        </div>
      </section>

      {relatedColumns.length ? (
        <section className={`${styles.lowerWrap} ${styles.readNext}`} aria-labelledby="read-next-title" data-column-block="related">
          <header className={styles.lowerHeading}>
            <div><span>READ NEXT</span><h2 id="read-next-title">함께 읽으면 좋은 글</h2></div>
            <Link className={`${styles.moreLink} ${styles.wideOnlyLink}`} href="/column">칼럼 전체 보기 →</Link>
          </header>
          <div className={styles.readNextGrid}>
            {relatedColumns.map((item) => (
              <Link href={`/column/${item.slug}`} key={item.slug}>
                <span className={styles.readNextImage}><Image src={getColumnCardCover(item)} alt="" fill sizes="(max-width: 760px) 112px, (max-width: 1240px) 30vw, 328px" /></span>
                <span className={styles.readNextText}>
                  <span>{getCategory(item.categorySlug)?.name}</span>
                  <b><TitleLines text={item.title} /></b>
                  <small>{item.readMinutes}분 읽기</small>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className={`${styles.lowerWrap} ${styles.shareRow}`}>
        <details className={styles.shareDisclosure} id="share-actions">
          <summary>공유·저장</summary>
          <ShareButtons content={content} title={column.title} summary={column.summary} url={pageUrl} image={new URL(columnShareImage(column) || `${pageUrl}/opengraph-image`, SITE_URL).href} kakaoKey={process.env.NEXT_PUBLIC_KAKAO_JS_KEY ?? ""} />
        </details>
        <Link className={`${styles.moreLink} ${relatedColumns.length ? styles.narrowOnlyLink : ""}`} href="/column">칼럼 전체 보기 →</Link>
      </div>

      <section className={styles.relatedBand}>
        <div className={`${styles.lowerWrap} ${styles.relatedInner}`}>
          <div>
            <span {...textEditProps("column.detail.related.eyebrow")}>{getText(content, "column.detail.related.eyebrow")}</span>
            <h2 {...textEditProps("column.detail.related.title")}>{getText(content, "column.detail.related.title")}</h2>
            <div className={styles.relatedChips}>{relatedTreatments.map((treatment) => <Link href={treatment.detailPath} key={treatment.slug}>{treatment.name}</Link>)}</div>
          </div>
          <div className={styles.relatedConsult}>
            <p {...textEditProps("column.detail.related.consult")}><span>{relatedConsultLead}</span>{relatedConsultRest ? <>{" "}<span>{relatedConsultRest}</span></> : null}</p>
            <div className={styles.relatedActions}><a href={"https://pf.kakao.com/_xkRRPG"} target="_blank" rel="noopener noreferrer">{getText(content, "column.consult.kakao")}</a><a href="tel:0269587525">02-6958-7525</a></div>
          </div>
        </div>
      </section>

      <ColumnFooter content={content} legal={getText(content, "column.detail.legal")} />
      {editor ? null : <HomeQuestionDialog content={content} columnSlug={column.slug} />}
      {mode === "public" ? <DevEditorMount page="column" content={content} /> : null}
    </main>
  );
}
