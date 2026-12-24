"use client";

import { Fragment, type ReactNode } from "react";
import { ColumnTextStyle } from "@/components/ColumnTextStyle";
import type { ColumnTextStyle as Typography } from "@/content/types";
import styles from "./HighlightedText.module.css";
import { splitColumnLines } from "@/lib/columnWebzine";
import { computeLineGroups, computeMeaningSegments } from "@/lib/lineBreakGroups";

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

type SplitLine = ReturnType<typeof splitColumnLines>[number];
type Run = { text: string; bold: boolean; highlight: boolean };

const REVIEW_MARKERS = ["[원장 확인]", "[광고 검토]"];

function buildRuns(line: SplitLine, reader: boolean, boldKeys: string[]): Run[] {
  const runs: Run[] = [];
  for (const character of line.characters) {
    const bold = character.formats.includes("**") || (reader && character.formats.includes("==")) || (!line.key && boldKeys.includes(line.sentence));
    const highlight = !reader && character.formats.includes("==");
    const previous = runs.at(-1);
    if (previous?.bold === bold && previous.highlight === highlight) previous.text += character.value;
    else runs.push({ text: character.value, bold, highlight });
  }
  return runs;
}

// Each computeLineGroups() group's own text never includes its trailing
// separator - the separator is its own, always-breakable piece here. This is
// the fix for the production bug where a trailing space baked inside a
// `.nb` (white-space:nowrap) span suppressed the only wrap opportunity
// between two consecutive glued groups, overflowing the line horizontally.
function buildGroupSpans(lineText: string): { text: string; noBreak: boolean }[] {
  const spans: { text: string; noBreak: boolean }[] = [];
  for (const group of computeLineGroups(lineText)) {
    if (group.text) spans.push({ text: group.text, noBreak: group.glued });
    if (group.sep) spans.push({ text: group.sep, noBreak: false });
  }
  return spans;
}

// Intersects the format-run partition and the no-break-group partition of
// the same line text, so every rendered piece carries both a format (bold/
// highlight) and a noBreak flag without disturbing either partition's text.
function sliceRunsByGroups(runs: Run[], lineText: string): (Run & { noBreak: boolean })[] {
  if (REVIEW_MARKERS.some((marker) => lineText.includes(marker))) {
    return runs.map((run) => ({ ...run, noBreak: false }));
  }
  const spans = buildGroupSpans(lineText);
  const pieces: (Run & { noBreak: boolean })[] = [];
  let runIndex = 0, runOffset = 0, spanIndex = 0, spanOffset = 0;
  while (runIndex < runs.length && spanIndex < spans.length) {
    const run = runs[runIndex];
    const span = spans[spanIndex];
    const take = Math.min(run.text.length - runOffset, span.text.length - spanOffset);
    pieces.push({ text: run.text.slice(runOffset, runOffset + take), bold: run.bold, highlight: run.highlight, noBreak: span.noBreak });
    runOffset += take;
    spanOffset += take;
    if (runOffset >= run.text.length) { runIndex++; runOffset = 0; }
    if (spanOffset >= span.text.length) { spanIndex++; spanOffset = 0; }
  }
  return pieces;
}

type Piece = Run & { noBreak: boolean };

function renderPiece(piece: Piece, key: string, showReview: boolean, renderText: ((text: string) => ReactNode) | undefined) {
  const text = <InlineRichText value={piece.text} showReview={showReview} renderText={renderText} />;
  const noBreak = piece.noBreak ? <span className="nb">{text}</span> : text;
  const emphasized = piece.highlight ? <mark>{noBreak}</mark> : noBreak;
  return <Fragment key={key}>{piece.bold ? <strong>{emphasized}</strong> : emphasized}</Fragment>;
}

function renderLine(line: SplitLine, key: string, className: string | undefined, showReview: boolean, renderText: ((text: string) => ReactNode) | undefined, reader: boolean, boldKeys: string[]) {
  const runs = buildRuns(line, reader, boldKeys);
  const lineText = runs.map((run) => run.text).join("");
  const pieces = sliceRunsByGroups(runs, lineText);
  const nodes = pieces.map((piece, index) => renderPiece(piece, String(index), showReview, renderText));
  return <span className={className} key={key}><span className={line.key ? "key" : undefined}>{nodes}</span></span>;
}

// Every line from splitColumnLines() is already one 구절 (clause) - the same
// split on every viewport, so each renders as its own "sl" block directly,
// no breakpoint toggle needed.
export function ColumnSentenceText({ value, keys = [], showReview = false, renderText, lineBlocks = true, reader = false, boldKeys = [] }: {
  value: string;
  keys?: string[];
  showReview?: boolean;
  renderText?: (text: string) => ReactNode;
  lineBlocks?: boolean;
  reader?: boolean;
  boldKeys?: string[];
}) {
  const lines = splitColumnLines(value, keys, lineBlocks, reader);
  return <>{lines.map((line, index) =>
    renderLine(line, String(index), lineBlocks ? "sl" : undefined, showReview, renderText, reader, boldKeys))}</>;
}

// Author-written paragraphs are no longer auto-split into 구절 blocks. A
// paragraph renders as continuous flowing text (word-break/line-break/
// text-wrap handle wrapping), with its own \n line breaks kept exactly where
// the author put them - except below 768px, a \n that falls *mid-sentence*
// collapses to a plain space (only a \n right after sentence-ending
// punctuation stays a visible line break on every width). Sentence-level
// key-sentence highlighting (.key) and .nb word-glue are preserved by still
// routing each \n-separated chunk through ColumnSentenceText in its flat
// (lineBlocks=false) mode - just no block-per-clause splitting.
const SENTENCE_END = /[.!?。！？][)\]）”’"'」』]*$/;

// Exported so the admin editor's non-editing preview can render a body
// paragraph exactly like the public page does - the edit screen must show
// what the live page will show, not a different (clause-blocked) layout.
export function BodyText({ value, keys = [], showReview = false, boldKeys = [], reader = false, renderText }: {
  value: string; keys?: string[]; showReview?: boolean; boldKeys?: string[]; reader?: boolean; renderText?: (text: string) => ReactNode;
}) {
  const lines = value.split("\n");
  return <>{lines.map((line, index) => (
    <Fragment key={index}>
      {index > 0
        ? (SENTENCE_END.test(lines[index - 1]) ? <>{" "}<br /></> : <>{" "}<br className="br-body" /></>)
        : null}
      <ColumnSentenceText value={line} keys={keys} showReview={showReview} boldKeys={boldKeys} reader={reader} renderText={renderText} lineBlocks={false} />
    </Fragment>
  ))}</>;
}

export function HighlightedParagraph({ value, lead, showReview = false, desktopBreaks = false, className, sentenceLines = false, bodyText = false, keySentences = [], boldKeys = [], reader = false, typography }: { value: string; lead?: string; showReview?: boolean; desktopBreaks?: boolean; className?: string; sentenceLines?: boolean; bodyText?: boolean; keySentences?: string[]; boldKeys?: string[]; reader?: boolean; typography?: Typography }) {
  const hasHighlight = value.includes("==") || Boolean(lead?.includes("=="));

  return (
    <p className={[hasHighlight ? styles.paragraph : "", desktopBreaks ? styles.desktopBreakParagraph : "", className ?? ""].filter(Boolean).join(" ")}>
      <ColumnTextStyle typography={typography}>
      {lead ? <><strong>{sentenceLines ? <ColumnSentenceText value={lead} keys={keySentences} showReview={showReview} reader={reader} boldKeys={boldKeys} /> : inlineParts(lead, showReview, desktopBreaks)}</strong>{value ? " " : null}</> : null}
      {sentenceLines ? <ColumnSentenceText value={value} keys={keySentences} showReview={showReview} reader={reader} boldKeys={boldKeys} />
        : bodyText ? <BodyText value={value} keys={keySentences} showReview={showReview} boldKeys={boldKeys} reader={reader} />
        : inlineParts(value, showReview, desktopBreaks)}
      </ColumnTextStyle>
    </p>
  );
}

// Compare box text (docs/mockups/column/13-column-compare-box.html): every
// stored line stays its own line. Side by side, a line wraps only between
// meaning units when it does not fit (a unit longer than the whole width
// wraps inside); stacked on phones, each unit takes its own line.
export function CompareBodyText({ value, showReview = false, boldKeys = [], reader = false }: {
  value: string; showReview?: boolean; boldKeys?: string[]; reader?: boolean;
}) {
  return <>{value.split("\n").map((line, index) => (
    <span className={styles.compareLine} key={index}>
      {line.trim() ? computeMeaningSegments(line).map((segment, segmentIndex) => (
        <Fragment key={segmentIndex}>
          {segmentIndex ? " " : null}
          <span className={styles.compareSegment}><ColumnSentenceText value={segment} showReview={showReview} boldKeys={boldKeys} reader={reader} lineBlocks={false} /></span>
        </Fragment>
      )) : "\u00a0"}
    </span>
  ))}</>;
}
