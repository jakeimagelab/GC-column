"use client";

import { Fragment, type ReactNode } from "react";
import styles from "./HighlightedText.module.css";
import { splitColumnLines } from "@/lib/columnWebzine";
import { computeLineGroups } from "@/lib/lineBreakGroups";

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

// Each group from computeLineGroups() already carries its own trailing
// whitespace, so the groups themselves are the ordered pieces - no separate
// separator spans to reinsert. A group is multi-word (and thus worth a
// no-break wrapper) only if whitespace remains after stripping its trailing
// separator.
function buildGroupSpans(lineText: string): { text: string; noBreak: boolean }[] {
  return computeLineGroups(lineText).map((group) => ({
    text: group,
    noBreak: /\s/.test(group.replace(/\s+$/, "")),
  }));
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

// Splits `piece` into two at `cut` (a character offset into piece.text),
// preserving its format/noBreak flags on both halves.
function splitPiece(piece: Piece, cut: number): [Piece, Piece] {
  return [{ ...piece, text: piece.text.slice(0, cut) }, { ...piece, text: piece.text.slice(cut) }];
}

function renderLine(line: SplitLine, key: string, className: string | undefined, showReview: boolean, renderText: ((text: string) => ReactNode) | undefined, reader: boolean, boldKeys: string[], breakOffset?: number) {
  const runs = buildRuns(line, reader, boldKeys);
  const lineText = runs.map((run) => run.text).join("");
  const pieces = sliceRunsByGroups(runs, lineText);

  const nodes: ReactNode[] = [];
  let offset = 0;
  pieces.forEach((piece, index) => {
    const start = offset;
    const end = start + piece.text.length;
    offset = end;
    if (breakOffset !== undefined && breakOffset > start && breakOffset < end) {
      const [before, after] = splitPiece(piece, breakOffset - start);
      nodes.push(renderPiece(before, `${index}-a`, showReview, renderText));
      nodes.push(<br className="sl-break" key={`${index}-br`} />);
      nodes.push(renderPiece(after, `${index}-b`, showReview, renderText));
    } else {
      nodes.push(renderPiece(piece, String(index), showReview, renderText));
      if (end === breakOffset) nodes.push(<br className="sl-break" key={`${index}-br`} />);
    }
  });

  return <span className={className} key={key}><span className={line.key ? "key" : undefined}>{nodes}</span></span>;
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
  const lines = splitColumnLines(value, keys, lineBlocks, reader);
  if (!lineBlocks) {
    return <>{lines.map((line, index) => renderLine(line, String(index), undefined, showReview, renderText, reader, boldKeys))}</>;
  }

  // Group consecutive lines sharing the same sentence: a group of 2 means
  // commaSplit() found a break point. Rendered as ONE "sl" block (the
  // sentence's text appears exactly once) with a responsive <br class="sl-break">
  // at that exact point - shown (forces a break) at >=768px to match the
  // original two-line desktop look, hidden below 768px so the sentence flows
  // and wraps naturally instead of orphaning a short fragment.
  const groups: SplitLine[][] = [];
  for (const line of lines) {
    const last = groups.at(-1);
    if (last && last[0].sentence === line.sentence) last.push(line);
    else groups.push([line]);
  }

  return <>{groups.map((group, index) => {
    if (group.length === 1) return renderLine(group[0], String(index), "sl", showReview, renderText, reader, boldKeys);
    const combined = { key: group[0].key, sentence: group[0].sentence, characters: group.flatMap((line) => line.characters) };
    return renderLine(combined, String(index), "sl", showReview, renderText, reader, boldKeys, group[0].characters.length);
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
