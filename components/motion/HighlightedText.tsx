"use client";

import { Fragment, type ReactNode } from "react";
import styles from "./HighlightedText.module.css";
import { splitColumnLines } from "@/lib/columnWebzine";

const INLINE_TOKEN = /(==[^=\n]+==|\*\*[^*\n]+\*\*|\[(?:광고 검토|원장 확인)\])/g;

function textWithDesktopBreaks(value: string, keyPrefix: string): ReactNode[] {
  return value.split("\n").flatMap((line, index) => [
    ...(index ? [<Fragment key={`${keyPrefix}-break-${index}`}><br className="br-d" />{" "}</Fragment>] : []),
    <Fragment key={`${keyPrefix}-line-${index}`}>{line}</Fragment>,
  ]);
}

function inlineParts(value: string, showReview: boolean, desktopBreaks: boolean, renderText?: (value: string) => ReactNode): ReactNode[] {
  const nodes: ReactNode[] = [];

  value.split(INLINE_TOKEN).forEach((part, index) => {
    if (!part) return;
    if (part.startsWith("==") && part.endsWith("==")) {
      nodes.push(<mark key={`${index}-${part}`}>{inlineParts(part.slice(2, -2), showReview, desktopBreaks, renderText)}</mark>);
      return;
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      nodes.push(<strong key={`${index}-${part}`}>{inlineParts(part.slice(2, -2), showReview, desktopBreaks, renderText)}</strong>);
      return;
    }
    if (part === "[광고 검토]" || part === "[원장 확인]") {
      if (showReview) {
        nodes.push(<span className={styles.reviewBadge} key={`${index}-${part}`}>{part.slice(1, -1)}</span>);
      }
      return;
    }
    if (desktopBreaks) {
      nodes.push(...textWithDesktopBreaks(part, `${index}-${part}`));
      return;
    }
    nodes.push(<Fragment key={`${index}-${part}`}>{renderText ? renderText(part) : part}</Fragment>);
  });

  return nodes;
}

export function InlineRichText({ value, showReview = false, desktopBreaks = false, renderText }: {
  value: string; showReview?: boolean; desktopBreaks?: boolean; renderText?: (value: string) => ReactNode;
}) {
  return <>{inlineParts(value, showReview, desktopBreaks, renderText)}</>;
}

export function ColumnSentenceText({ value, keys = [], showReview = false, renderText, lineBlocks = true, reader = false, boldKeys = [] }: {
  value: string;
  keys?: string[];
  showReview?: boolean;
  renderText?: (text: string) => ReactNode;
  lineBlocks?: boolean;
  reader?: boolean;
  boldKeys?: string[];
}) {
  return <>{splitColumnLines(value, keys, lineBlocks, reader).map((line, index) => {
    const runs: { text: string; bold: boolean; highlight: boolean }[] = [];
    for (const character of line.characters) {
      const bold = character.formats.includes("**") || (reader && character.formats.includes("==")) || (!line.key && boldKeys.includes(line.sentence));
      const highlight = !reader && character.formats.includes("==");
      const previous = runs.at(-1);
      if (previous?.bold === bold && previous.highlight === highlight) previous.text += character.value;
      else runs.push({ text: character.value, bold, highlight });
    }
    return <span className={lineBlocks ? "sl" : undefined} key={index}><span className={line.key ? "key" : undefined}>{runs.map((run, runIndex) => {
      const text = <InlineRichText value={run.text} showReview={showReview} renderText={renderText} />;
      const emphasized = run.highlight ? <mark>{text}</mark> : text;
      return <Fragment key={runIndex}>{run.bold ? <strong>{emphasized}</strong> : emphasized}</Fragment>;
    })}</span></span>;
  })}</>;
}

export function HighlightedParagraph({ value, lead, showReview = false, desktopBreaks = false, className, sentenceLines = false, keySentences = [], boldKeys = [], reader = false }: { value: string; lead?: string; showReview?: boolean; desktopBreaks?: boolean; className?: string; sentenceLines?: boolean; keySentences?: string[]; boldKeys?: string[]; reader?: boolean }) {
  const hasHighlight = value.includes("==") || Boolean(lead?.includes("=="));

  return (
    <p className={[hasHighlight ? styles.paragraph : "", desktopBreaks ? styles.desktopBreakParagraph : "", className ?? ""].filter(Boolean).join(" ")}>
      {lead ? <><strong>{sentenceLines ? <ColumnSentenceText value={lead} keys={keySentences} showReview={showReview} reader={reader} boldKeys={boldKeys} /> : inlineParts(lead, showReview, desktopBreaks)}</strong>{value ? " " : null}</> : null}
      {sentenceLines ? <ColumnSentenceText value={value} keys={keySentences} showReview={showReview} reader={reader} boldKeys={boldKeys} /> : inlineParts(value, showReview, desktopBreaks)}
    </p>
  );
}
