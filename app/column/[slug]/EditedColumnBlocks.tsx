import { Fragment, type ReactNode } from "react";
import type { JSONContent } from "@tiptap/core";
import type { ColumnArticleSection, ColumnFigureImage, ColumnTextStyle as Typography } from "@/content/types";
import { ColumnFigure } from "@/components/ColumnFigure";
import { ColumnTextStyle } from "@/components/ColumnTextStyle";
import { LayerDiagram } from "@/components/LayerDiagram";
import { HighlightedParagraph, ColumnSentenceText } from "@/components/motion/HighlightedText";
import { inlineToSource, safeHref } from "@/lib/columnEditorDoc";
import { ColumnCompareCards } from "@/components/ColumnCompareMix";
import type { SiteContent } from "@/content/site-content-types";
import styles from "./page.module.css";

export function hasRichMarks(node?: JSONContent): boolean {
  return !!node && (!!node.marks?.some(mark => !["bold", "highlight"].includes(mark.type)) || !!node.content?.some(hasRichMarks));
}

export function hasAnyMarks(node?: JSONContent): boolean { return !!node && (!!node.marks?.length || !!node.content?.some(hasAnyMarks)); }

export function EditedInline({ node }: { node: JSONContent }) {
  return <>{node.content?.map((part, index) => {
    if (part.type === "hardBreak") { const before = node.content?.[index - 1]?.text ?? ""; return <Fragment key={index}>{" "}<br className={/[.!?。！？][”’\"')\]]*\s*$/.test(before) ? undefined : "br-body"}/></Fragment>; }
    if (part.type !== "text") return null;
    let rendered: ReactNode = part.text;
    for (const mark of part.marks ?? []) {
      if (mark.type === "bold") rendered = <strong>{rendered}</strong>;
      else if (mark.type === "italic") rendered = <em>{rendered}</em>;
      else if (mark.type === "underline") rendered = <u className={styles.editorUnderline}>{rendered}</u>;
      else if (mark.type === "highlight") rendered = <span className="key">{rendered}</span>;
      else if (mark.type === "accent") rendered = <span className={styles.editorAccent}>{rendered}</span>;
      else if (mark.type === "leadEmphasis") rendered = <span className={styles.editorLeadEmphasis}>{rendered}</span>;
      else if (mark.type === "strike") rendered = <s>{rendered}</s>;
      else if (mark.type === "code") rendered = <code>{rendered}</code>;
      else if (mark.type === "link" && safeHref(mark.attrs?.href)) rendered = <a href={safeHref(mark.attrs?.href)}>{rendered}</a>;
    }
    return <Fragment key={index}>{rendered}</Fragment>;
  })}</>;
}

export function EditedSectionBlocks({ blocks, section, keys, highlight, figureNumber, showReview, content }: { blocks: JSONContent[]; section: ColumnArticleSection; keys: string[]; highlight: (index: number) => string[]; figureNumber: (node: JSONContent) => number; showReview: boolean; content: SiteContent }) {
  let index = -1;
  const render = (node: JSONContent, key: number): ReactNode => {
    const raw = inlineToSource(node);
    const typography = node.attrs?.typography as Typography | undefined;
    const data = node.attrs?.data;
    if (node.type === "sectionHeader") return null;
    if (node.type === "columnDivider") return <hr key={key} className={styles.columnDivider} />;
    if (node.type === "columnFigure") {
      const figure = data as ColumnFigureImage & { kind?: string; needsReview?: boolean };
      const number = figureNumber(node);
      return figure.kind === "layers" ? <div key={key} className={`${styles.figureMotion} ${styles.wide}`}><LayerDiagram caption={`그림 ${number}. ${figure.caption}`} showReview={showReview && figure.needsReview}/></div> : <div key={key} className={styles.inlineFigure}><ColumnFigure figure={figure} number={number}/></div>;
    }
    if (node.type === "comparisonTable") {
      const table = data as NonNullable<ColumnArticleSection["table"]>;
      return <div key={key} className={styles.tableViewport}><div className={styles.tableScroll}><table>{table.caption ? <caption>{table.caption}</caption> : null}<thead><tr>{table.head.map((cell, i) => <th key={i} scope="col">{cell.trim() || "—"}</th>)}</tr></thead><tbody>{table.rows.map((row, i) => <tr key={i}>{table.head.map((_, j) => j === 0 ? <th key={j} scope="row">{row[j]?.trim() || "—"}</th> : <td key={j}>{row[j]?.trim() || "—"}</td>)}</tr>)}</tbody></table></div></div>;
    }
    if (node.type === "calloutCard") {
      const card = data as NonNullable<ColumnArticleSection["callout"]>;
      return <aside key={key} className={styles.callout}><span>{card.eyebrow}</span><h3>{card.title}</h3><p><ColumnSentenceText value={card.body} showReview={showReview} reader boldKeys={keys}/></p></aside>;
    }
    if (node.type === "twoCards") {
      const cards = data as NonNullable<ColumnArticleSection["twoCol"]>;
      return <ColumnCompareCards key={key} items={cards.items} content={content} showReview={showReview} keys={keys} />;
    }
    if (node.type === "bulletList" || node.type === "orderedList") {
      const Tag = node.type === "bulletList" ? "ul" : "ol";
      return <Tag key={key} className={styles.editorList}>{node.content?.map((item, i) => <li key={i}>{item.content?.map(render)}</li>)}</Tag>;
    }
    if (node.type === "blockquote") return <blockquote key={key} className={styles.pullQuote}>{node.content?.map(render)}</blockquote>;
    if (!raw.trim() || (!showReview && raw.includes("[원장 확인]"))) return null;
    index++;
    if (node.type === "lead" && hasRichMarks(node)) return <p key={key} className={styles.lead}><ColumnTextStyle typography={typography}><EditedInline node={node}/></ColumnTextStyle></p>;
    if (node.type === "lead") return <HighlightedParagraph key={key} value="" lead={raw} showReview={showReview} sentenceLines reader boldKeys={keys} typography={typography} keySentences={highlight(0)} className={styles.lead}/>;
    if (node.type === "heading") return <h3 key={key} className={styles.subheading}><ColumnTextStyle typography={typography}><EditedInline node={node}/></ColumnTextStyle></h3>;
    if (node.type === "pullQuote") return <blockquote key={key} className={styles.pullQuote}><ColumnTextStyle typography={typography}>{hasRichMarks(node) ? <EditedInline node={node}/> : <ColumnSentenceText value={raw} showReview={showReview} lineBlocks={false} reader boldKeys={keys} keys={highlight(index + Number(!section.lead))}/>}</ColumnTextStyle></blockquote>;
    if (hasRichMarks(node)) return <p key={key}><ColumnTextStyle typography={typography}><EditedInline node={node}/></ColumnTextStyle></p>;
    return <HighlightedParagraph key={key} value={raw} showReview={showReview} bodyText reader boldKeys={keys} typography={typography} keySentences={highlight(index + Number(!section.lead))}/>;
  };
  return <>{blocks.map(render)}</>;
}
