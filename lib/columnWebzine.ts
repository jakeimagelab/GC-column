import type { Column, ColumnArticleSection, ColumnFigureImage, ColumnFigureSize } from "@/content/types";
import { formattedCharacters } from "@/lib/motion";

export const inlineColumnImage = /^!\[([^\]]*)\]\(([^)]+)\)$/;
export const isColumnQuote = (value: string) => value.startsWith("> ");
export const columnQuoteText = (value: string) => value.replace(/^> /, "");
export const isColumnParagraph = (value: string) => !inlineColumnImage.test(value.trim()) && !/^###\s/.test(value) && !isColumnQuote(value);

const figureDimensions: Record<string, { width: number; height: number }> = {
  "/uploads/glory-column-treatment-depth-comparison.png": { width: 3600, height: 2320 },
  "/uploads/glory-column-hero-consultation.webp": { width: 2400, height: 1600 },
  "/uploads/columns/ulthera-prime-shots/director-treatment.jpg": { width: 1800, height: 1200 },
  "/uploads/columns/ulthera-prime-shots/figure-1.png": { width: 3600, height: 2200 },
  "/uploads/columns/ulthera-low-volume-face/figure-1.png": { width: 371, height: 434 },
  "/uploads/columns/thermage-vs-ulthera/figure-1.png": { width: 500, height: 561 },
  "/uploads/columns/thermage-vs-ulthera/figure-2.png": { width: 744, height: 525 },
  "/uploads/columns/thermage-vs-ulthera/director-treatment.jpg": { width: 1800, height: 1200 },
  "/uploads/columns/lifting-cold-compress/figure-1.png": { width: 346, height: 372 },
};

export const figureWidths: Record<ColumnFigureSize, number> = { small: 360, body: 720, wide: 1040 };
export const figureSizes = [["small", "작게"], ["body", "본문 폭"], ["wide", "넓게"]] as const;

const wideDiagrams = new Set([
  "/uploads/glory-column-treatment-depth-comparison.png",
  "/uploads/columns/ulthera-prime-shots/figure-1.png",
]);

export function sizedColumnFigure<T extends ColumnFigureImage>(figure: T): T {
  const path = figure.src.replace(/^https?:\/\/[^/]+\/storage\/v1\/object\/public\/column-images/, "");
  const dimensions = figureDimensions[path];
  return { ...figure, width: figure.width ?? dimensions?.width, height: figure.height ?? dimensions?.height,
    size: figure.size ?? (wideDiagrams.has(path) ? "wide" : "body") };
}

export function resolveInlineFigure(section: ColumnArticleSection, value: string): ColumnFigureImage | undefined {
  const match = inlineColumnImage.exec(value.trim());
  if (!match) return;
  const [, caption, src] = match;
  const metadata = section.inlineFigures?.find((figure) => figure.src === src);
  return sizedColumnFigure({ ...metadata, src, caption, alt: metadata?.alt ?? caption });
}

// Older articles embedded subheadings in their paragraphs. Convert them into
// the same numbered sections used by the editor, retaining every original
// heading, paragraph, figure position and existing section anchor.
export function normalizeColumnLayout(column: Column): Column {
  const ids = new Set(column.sections.flatMap((section) => section.kind === "image" ? [] : [section.id]));
  let no = 0;
  const sections = column.sections.flatMap((section): Column["sections"] => {
    if (section.kind === "image") return [sizedColumnFigure(section)];
    const { figure, table, callout, twoCol, ...base } = section;
    const parts: ColumnArticleSection[] = [{ ...base, kind: "section", body: [] }];
    for (const paragraph of section.body) {
      const heading = /^###\s+([\s\S]+)$/.exec(paragraph);
      if (!heading) {
        parts[parts.length - 1].body.push(paragraph);
        continue;
      }
      let id = `${section.id}-sub-${parts.length}`;
      while (ids.has(id)) id += "-sub";
      ids.add(id);
      parts.push({ kind: "section", id, no: "", heading: heading[1], body: [] });
    }
    const last = parts[parts.length - 1];
    if (figure) last.figure = figure.kind === "image" ? sizedColumnFigure(figure) : figure;
    if (table) last.table = table;
    if (callout) last.callout = callout;
    if (twoCol) last.twoCol = twoCol;
    return parts.map((part) => ({
      ...part,
      no: String(++no).padStart(2, "0"),
      inlineFigures: part.body.flatMap((paragraph) => {
        const image = resolveInlineFigure(section, paragraph);
        return image ? [image] : [];
      }),
    }));
  });
  return { ...column, sections };
}

// An imported section may start with a second heading and have no paragraphs
// of its own. Keep the original parent heading and anchor without inventing a
// sentence or treating all empty sections as publishable.
export function isColumnHeadingGroup(section: ColumnArticleSection, next?: ColumnArticleSection) {
  return section.body.length === 0 && Boolean(next?.id.startsWith(`${section.id}-sub-`));
}

export function figureMarker(figure: ColumnFigureImage) {
  return `![${figure.caption.replace(/[\]\r\n]/g, " ")}](${figure.src})`;
}

type Range = { start: number; end: number };
const punctuation = /[.?!。！？]/;
const opening = /[（(\[{]/;
const closing = /[）)\]}]/;
const closers = /[”’"'」』）)\]}]/;

function sentenceRanges(value: string): Range[] {
  const ranges: Range[] = [];
  let start = 0;
  let depth = 0;
  for (let i = 0; i < value.length; i++) {
    const character = value[i];
    if (opening.test(character)) depth++;
    if (closing.test(character)) depth = Math.max(0, depth - 1);
    if (depth || !punctuation.test(character)) continue;
    // Decimal points and period-delimited Latin abbreviations belong to the sentence.
    if (character === "." && /[a-z\d]/i.test(value[i - 1] ?? "") && /[a-z\d]/i.test(value[i + 1] ?? "")) continue;
    while (i + 1 < value.length && (punctuation.test(value[i + 1]) || closers.test(value[i + 1]))) i++;
    while (i + 1 < value.length && /\s/.test(value[i + 1])) i++;
    ranges.push({ start, end: i + 1 });
    start = i + 1;
  }
  if (start < value.length) ranges.push({ start, end: value.length });
  return ranges;
}

function commaSplit(value: string, range: Range): number | undefined {
  const sentence = value.slice(range.start, range.end);
  if (sentence.trim().length <= 38) return;
  const midpoint = (range.start + range.end) / 2;
  let depth = 0;
  let nearest: number | undefined;
  for (let i = range.start; i < range.end; i++) {
    const character = value[i];
    if (opening.test(character)) depth++;
    if (closing.test(character)) depth = Math.max(0, depth - 1);
    if (!depth && /[,，]/.test(character) && value.slice(i + 1, range.end).trim()) {
      const split = i + 1;
      if (nearest === undefined || Math.abs(split - midpoint) < Math.abs(nearest - midpoint)) nearest = split;
    }
  }
  return nearest;
}

export function normalizedSentence(value: string) {
  return formattedCharacters(value).map(({ value }) => value).join("")
    .replace(/\[(?:원장 확인|광고 검토)(?::[^\]]+)?\]/g, "").replace(/\s+/g, " ").trim();
}

export function columnSentences(value: string) {
  const characters = formattedCharacters(value);
  const plain = characters.map(({ value }) => value).join("");
  return sentenceRanges(plain).map((range) => ({
    text: normalizedSentence(plain.slice(range.start, range.end)),
    start: characters[range.start]?.offset ?? 0,
    end: (characters[range.end - 1]?.offset ?? -1) + 1,
  })).filter(({ text }) => text);
}

export function selectedColumnSentences(value: string, start: number, end: number) {
  const selected: string[] = [];
  const breaks = [...value.matchAll(/\n[\t ]*\n(?:[\t ]*\n)*/g)];
  let offset = 0;
  for (const boundary of [...breaks, { index: value.length, 0: "" }]) {
    const paragraph = value.slice(offset, boundary.index);
    for (const sentence of columnSentences(paragraph)) {
      if (offset + sentence.start < end && start < offset + sentence.end) selected.push(sentence.text);
    }
    offset = boundary.index + boundary[0].length;
  }
  return selected;
}

export function getColumnSentences(column: Pick<Column, "sections">): string[] {
  return [...new Set(column.sections.flatMap((section) => section.kind === "image" ? [] : [section.lead ?? "", ...section.body].flatMap((value) =>
    inlineColumnImage.test(value.trim()) || /^###\s/.test(value) ? [] : columnSentences(columnQuoteText(value)).map(({ text }) => text),
  )))];
}

export function confirmedKeySentences(column: Pick<Column, "sections" | "key_sentences">): string[] {
  const available = new Set(getColumnSentences(column));
  return [...new Set(column.key_sentences ?? [])].filter((value) => available.has(value)).slice(0, 3);
}

export function splitColumnLines(value: string, keySentences: string[] = [], splitLongSentences = true, keyOnce = false) {
  const characters = formattedCharacters(value);
  const plain = characters.map(({ value }) => value).join("");
  const keys = new Set(keySentences.map(normalizedSentence));
  let highlighted = false;
  return sentenceRanges(plain).flatMap((range) => {
    const split = splitLongSentences ? commaSplit(plain, range) : undefined;
    const parts = split === undefined ? [range] : [{ start: range.start, end: split }, { start: split, end: range.end }];
    const sentence = normalizedSentence(plain.slice(range.start, range.end));
    const key = keys.has(sentence) && (!keyOnce || !highlighted);
    if (key) highlighted = true;
    return parts.map((part) => ({ key, sentence, characters: characters.slice(part.start, part.end) }));
  });
}

// Prefer the director's confirmed sentence. An existing highlighter is the
// fallback; any further emphasis in the section is rendered in bold.
export function firstSectionHighlight(values: string[], keys: string[]) {
  const sentences = values.map(columnSentences);
  for (const [index, list] of sentences.entries()) {
    const match = list.find(({ text }) => keys.includes(text));
    if (match) return { index, sentence: match.text };
  }
  for (const [index, list] of sentences.entries()) {
    const marked = formattedCharacters(values[index]).filter(({ formats }) => formats.includes("=="));
    const match = list.find(({ start, end }) => marked.some(({ offset }) => start <= offset && offset < end));
    if (match) return { index, sentence: match.text };
  }
}

export function splitPastedParagraphs(value: string) {
  return value.replace(/\r\n?/g, "\n").split(/\n[\t ]*\n(?:[\t ]*\n)*/);
}

export function sliceColumnFormatted(value: string, start: number, end: number) {
  const characters = formattedCharacters(value).filter((character) => character.offset >= start && character.offset < end);
  let text = "";
  let active: ("**" | "==")[] = [];
  for (const character of characters) {
    const formats = (["**", "=="] as const).filter((format) => character.formats.includes(format));
    let common = 0;
    while (common < active.length && common < formats.length && active[common] === formats[common]) common++;
    text += active.slice(common).reverse().join("") + formats.slice(common).join("") + character.value;
    active = formats;
  }
  return text + active.reverse().join("");
}
