import { Fragment, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import type { JSONContent } from "@tiptap/core";
import type { Column, ColumnArticleSection, ColumnFigureImage, ColumnTextStyle as Typography } from "@/content/types";
import type { SiteContent } from "@/content/site-content-types";
import { getImage } from "@/content/site-content-types";
import { ImageSlot } from "@/components/ImageSlot";
import { ColumnFigure } from "@/components/ColumnFigure";
import { LayerDiagram } from "@/components/LayerDiagram";
import { ColumnCompareCards } from "@/components/ColumnCompareMix";
import { ColumnSentenceText } from "@/components/motion/HighlightedText";
import { ColumnRichText, layoutBlock } from "@/components/ColumnRichText";
import { ColumnTable } from "@/components/ColumnTable";
import { typographyCss } from "@/lib/columnTypography";
import { answerLayouts, hiddenOnWeb, plainLayout, sectionLayouts, titleLayout, withoutReviewMarkers } from "@/lib/columnTextLayout";
import styles from "./page.module.css";

// The column page drawn from its editor document, with the markup of the
// editor's node views (app/admin/columnEditorViews.tsx): the editor shows
// this same document in the same structure with the same CSS, so the page
// and the editing canvas look the same at every width.

export type ColumnDocumentContext = {
  column: Column;
  content: SiteContent;
  categoryEn: string;
  years: number | string;
  trustChips: string[];
  keys: string[];
  verdictNames: string[];
  primaryTreatmentName?: string;
  tableHint: string;
  showReview: boolean;
  cover: string;
  coverAlt: string;
  dateSegments: ReactNode[];
  answerVideo?: ReactNode;
  contents: { id: string; label: string }[];
};

const textTypes = new Set(["paragraph", "lead", "pullQuote", "heading", "sectionHeader", "columnTitle", "shortAnswerTitle", "summaryPoint", "answerNote"]);
const styleOf = (node: JSONContent | undefined): CSSProperties | undefined => typographyCss(node?.attrs?.typography as Typography | undefined);
// A text block: its typography, and spaces kept as in the editor
// (styles.textBlock, white-space: pre-wrap unless the block's own CSS says
// otherwise), so line ends are drawn exactly as there.
const textProps = (node: JSONContent | undefined, className?: string) => ({ className: className ? `${styles.textBlock} ${className}` : styles.textBlock, style: styleOf(node) });
const textOf = (node: JSONContent | undefined) => layoutBlock(node).text;
const children = (node: JSONContent | undefined) => node?.content ?? [];

export function ColumnHero({ doc, context }: { doc: JSONContent; context: ColumnDocumentContext }) {
  const { column, content, years, dateSegments } = context;
  const title = children(doc).find((node) => node.type === "columnTitle");
  const photo = getImage(content, "home.doctor.photo");
  return (
    <header className={styles.articleCover} data-detail-hero>
      <figure className={styles.coverBanner} data-webzine-cover>
        <Image src={context.cover} alt={context.coverAlt} fill sizes="100vw" preload />
      </figure>
      <div className={styles.articleCoverInner} data-webzine-header>
        <div className={styles.titleBox}>
          <div className={styles.issueLine} data-detail-entry="breadcrumb">
            <span>{context.categoryEn}</span><span aria-hidden="true">·</span><span>{`${column.readMinutes} MIN READ`}</span>
          </div>
          <h1 {...textProps(title)}><ColumnRichText node={title} layout={titleLayout(layoutBlock(title))} showReview={context.showReview} /></h1>
          <div className={styles.bylineRow} data-detail-entry="byline">
            <div className={styles.byline}>
              <ImageSlot className={styles.avatar} label="" alt={photo.alt} image={photo} sizes="52px" />
              <div>
                <p><b>언주역 글로리의원 이호 대표원장</b><span className={styles.bylineExperience}>(피부미용진료 {years}년)이</span> 직접 답했습니다</p>
                <small className={styles.dateLine}>
                  {/* Each item stays on one line; a narrow screen wraps only after a "·". */}
                  {dateSegments.map((segment, index) => (
                    <Fragment key={index}><span className={styles.dateSegment}>{segment}{index < dateSegments.length - 1 ? " ·" : null}</span>{index < dateSegments.length - 1 ? " " : null}</Fragment>
                  ))}
                </small>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

function Chunk({ kind, children: content }: { kind: string; children: ReactNode }) {
  return <div className={styles.bodyLayout} data-editor-chunk={kind}><article className={styles.article}>{content}</article></div>;
}

function AnswerChunk({ node, context }: { node?: JSONContent; context: ColumnDocumentContext }) {
  const { keys, showReview } = context;
  const parts = children(node);
  const title = parts.find((part) => part.type === "shortAnswerTitle");
  const note = parts.find((part) => part.type === "answerNote");
  const paragraphs = parts.filter((part) => part.type === "paragraph");
  const layouts = answerLayouts(layoutBlock(title), paragraphs.map(layoutBlock), keys, context.verdictNames);
  const visible = (part: JSONContent | undefined) => !!part && !hiddenOnWeb(part.type!, textOf(part), "shortAnswerBox");
  const hasAnswer = !!node && (keys.length > 0 || visible(title) || paragraphs.some(visible) || visible(note));
  if (!hasAnswer && !context.trustChips.length && !context.answerVideo) return null;
  const shortAnswer = hasAnswer ? (
    <section className={styles.shortAnswer} id="ans">
      <span>{String(node?.attrs?.eyebrow || context.column.shortAnswer?.eyebrow || "핵심 답변")}</span>
      {visible(title) ? <h2 {...textProps(title)}><ColumnRichText node={title} layout={layouts.title} showReview={showReview} /></h2> : null}
      {paragraphs.map((paragraph, index) => visible(paragraph)
        ? <p key={index} {...textProps(paragraph, layouts.paragraphs[index].verdict ? styles.verdict : undefined)}><ColumnRichText node={paragraph} layout={layouts.paragraphs[index]} showReview={showReview} /></p>
        : null)}
      {keys.length ? <ul className={styles.keySentences}>{keys.map((sentence, index) => <li key={sentence}>{index === 0 && layouts.keyListHighlight ? <span className="key">{sentence}</span> : <strong>{sentence}</strong>}</li>)}</ul> : null}
      {visible(note) ? <small><ColumnRichText node={note} layout={plainLayout(textOf(note))} showReview={showReview} /></small> : null}
    </section>
  ) : null;
  return (
    <Chunk kind="answer">
      <div className={styles.answerLead} data-answer-layout={shortAnswer && context.answerVideo ? "split" : "single"}>
        {context.trustChips.length ? <div className={styles.trustChips}>{context.trustChips.map((chip) => <span key={chip}>{chip}</span>)}</div> : null}
        {shortAnswer || context.answerVideo ? (
          <div className={styles.answerRow}>
            {shortAnswer}
            {context.answerVideo ? <div className={styles.answerVideo}>{context.answerVideo}</div> : null}
          </div>
        ) : null}
      </div>
    </Chunk>
  );
}

function SummaryChunk({ node, context }: { node: JSONContent; context: ColumnDocumentContext }) {
  const points = children(node).filter((point) => !hiddenOnWeb(point.type!, textOf(point), "summaryBox"));
  if (!points.length && !context.showReview) return null;
  return (
    <Chunk kind="summary">
      <section className={styles.quickAnswer} id="a30">
        <div className={styles.quickCopy}>
          <span>핵심 요약 · 원장이 직접 답합니다</span>
          <ul className={styles.quickPoints} id="summary">
            {points.map((point, index) => <li key={index} {...textProps(point)}><ColumnRichText node={point} layout={plainLayout(textOf(point))} showReview={context.showReview} /></li>)}
          </ul>
        </div>
        {context.contents.length ? (
          <nav className={styles.contentsBox} aria-label="이 글의 목차">
            <b>CONTENTS</b>
            {context.contents.map((item) => <a href={`#${item.id}`} key={item.id}>{item.label}</a>)}
          </nav>
        ) : null}
      </section>
    </Chunk>
  );
}

function figureNumbers(doc: JSONContent) {
  const numbers = new Map<JSONContent, number>();
  for (const node of children(doc)) {
    if (node.type === "columnFigure") numbers.set(node, numbers.size + 1);
    else for (const block of children(node)) if (block.type === "columnFigure") numbers.set(block, numbers.size + 1);
  }
  return numbers;
}

function FigureBlock({ data, number, showReview }: { data: ColumnFigureImage & { kind?: string; needsReview?: boolean }; number: number; showReview: boolean }) {
  if (data.kind === "layers") return <div className={`${styles.figureMotion} ${styles.wide}`}><LayerDiagram caption={`그림 ${number}. ${data.caption}`} showReview={showReview && data.needsReview} /></div>;
  return <div className={styles.inlineFigure} data-detail-reveal-observer><ColumnFigure figure={data} number={number} /></div>;
}

function SectionChunk({ node, number, figure, context }: { node: JSONContent; number: number; figure: (node: JSONContent) => number; context: ColumnDocumentContext }) {
  const { keys, showReview, content } = context;
  const blocks = children(node);
  const layouts = sectionLayouts(blocks.map((block) => ({ type: block.type!, ...(textTypes.has(block.type!) ? layoutBlock(block) : { text: "", marked: [] }) })), keys);
  const header = blocks.find((block) => block.type === "sectionHeader");
  const en = String(header?.attrs?.en ?? "");
  const render = (block: JSONContent, index: number): ReactNode => {
    const data = block.attrs?.data;
    if (block.type === "sectionHeader") return null;
    if (textTypes.has(block.type!)) {
      const text = textOf(block);
      if (!showReview && hiddenOnWeb(block.type!, text, "columnSection")) return null;
      const layout = layouts[index];
      const inner = <ColumnRichText node={block} layout={layout} showReview={showReview} />;
      if (block.type === "lead") return <p key={index} {...textProps(block, styles.lead)}>{inner}</p>;
      if (block.type === "pullQuote") return <blockquote key={index} {...textProps(block, styles.pullQuote)}>{inner}</blockquote>;
      if (block.type === "heading") return <h3 key={index} {...textProps(block, styles.subheading)}>{inner}</h3>;
      return <p key={index} {...textProps(block)}>{inner}</p>;
    }
    if (block.type === "columnDivider") return <hr key={index} className={styles.columnDivider} />;
    if (block.type === "columnFigure") return <FigureBlock key={index} data={data} number={figure(block)} showReview={showReview} />;
    if (block.type === "comparisonTable") return <div key={index} className={styles.tableViewport}><ColumnTable table={data} primary={context.primaryTreatmentName ?? "__"} hint={context.tableHint} /></div>;
    if (block.type === "calloutCard") {
      const card = data as NonNullable<ColumnArticleSection["callout"]>;
      return <aside key={index} className={styles.callout}><span>{card.eyebrow}</span><h3>{card.title}</h3><p><ColumnSentenceText value={showReview ? card.body : withoutReviewMarkers(card.body)} showReview={showReview} lineBlocks={false} reader boldKeys={keys} /></p></aside>;
    }
    if (block.type === "twoCards") return <ColumnCompareCards key={index} items={(data as NonNullable<ColumnArticleSection["twoCol"]>).items} content={content} showReview={showReview} keys={keys} />;
    const nested = (item: JSONContent, key: number): ReactNode => textTypes.has(item.type!)
      ? <p key={key} {...textProps(item)}><ColumnRichText node={item} layout={plainLayout(textOf(item))} showReview={showReview} /></p>
      : item.type === "listItem" ? <li key={key}>{children(item).map(nested)}</li>
        : item.type === "bulletList" ? <ul key={key} className={styles.editorList}>{children(item).map(nested)}</ul>
          : item.type === "orderedList" ? <ol key={key} className={styles.editorList}>{children(item).map(nested)}</ol> : null;
    if (block.type === "blockquote") return <blockquote key={index} className={styles.pullQuote}>{children(block).map(nested)}</blockquote>;
    if (block.type === "bulletList" || block.type === "orderedList") return nested(block, index);
    return null;
  };
  return (
    <Chunk kind="section">
      <div className={styles.sections}>
        <section className={styles.articleSection} id={String(node.attrs?.meta?.id ?? "")} data-detail-reveal="section">
          <div data-editor-section-head="">
            <div className={styles.sectionMarker}>
              <span data-section-number>{String(number).padStart(2, "0")}</span>
              {en ? <b>{en}</b> : null}
            </div>
            <h2 {...textProps(header)}><ColumnRichText node={header} layout={plainLayout(textOf(header))} showReview={showReview} /></h2>
          </div>
          {blocks.map(render)}
        </section>
      </div>
    </Chunk>
  );
}

// Everything between the hero and the FAQ, in document order.
export function ColumnBody({ doc, context, closing }: { doc: JSONContent; context: ColumnDocumentContext; closing?: ReactNode }) {
  const numbers = figureNumbers(doc);
  const figure = (node: JSONContent) => numbers.get(node) ?? 1;
  let section = 0;
  const nodes = children(doc);
  const answer = nodes.find((node) => node.type === "shortAnswerBox");
  return (
    <div className={styles.docFlow} data-article-body>
      {!answer ? <AnswerChunk context={context} /> : null}
      {nodes.map((node, index) => {
        if (node.type === "shortAnswerBox") return <AnswerChunk key={index} node={node} context={context} />;
        if (node.type === "summaryBox") return <SummaryChunk key={index} node={node} context={context} />;
        if (node.type === "columnSection") return <SectionChunk key={index} node={node} number={++section} figure={figure} context={context} />;
        if (node.type === "columnFigure") return <Chunk key={index} kind="figure"><div className={styles.sections}><div className={styles.imageOnlyObserver} data-detail-reveal-observer><ColumnFigure figure={node.attrs?.data} number={figure(node)} /></div></div></Chunk>;
        return null;
      })}
      {closing}
    </div>
  );
}
