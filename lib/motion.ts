export const COLUMN_TRANSITION_ENABLED = false;
export const SCROLL_WORLD_ENABLED = false;

export const MOTION_EASE = "cubic-bezier(.2,.8,.2,1)";
export const MOTION_DRAW_EASE = "cubic-bezier(.77,0,.18,1)";

export type MotionReveal = "up" | "line" | "mask" | "clip" | "draw" | "zoom" | "highlight" | "table";

export function isVisualEditingMode() {
  if (typeof window === "undefined") return false;
  if (document.body?.classList.contains("devEditActive")) return true;
  if (process.env.NODE_ENV !== "development") return false;
  const search = new URLSearchParams(window.location.search);
  return search.get("edit") === "1" || search.get("content-board-preview") === "1";
}

const HIGHLIGHT_PATTERN = /==([^=\n]+)==/g;
const BOLD_PATTERN = /\*\*([^*\n]+)\*\*/g;
const REVIEW_MARKER_PATTERN = /\s*\[(?:원장 확인|광고 검토)\]/g;

type InlineFormat = "**" | "==";
type FormattedCharacter = { value: string; offset: number; formats: InlineFormat[] };

export function formattedCharacters(value: string, offset = 0, formats: InlineFormat[] = []): FormattedCharacter[] {
  const result: FormattedCharacter[] = [];
  function plain(from: number, to: number) {
    for (let index = from; index < to; index++) result.push({ value: value[index], offset: offset + index, formats });
  }
  let cursor = 0;
  for (const match of value.matchAll(/==[^=\n]+==|\*\*[^*\n]+\*\*/g)) {
    const index = match.index;
    const marker = match[0].slice(0, 2) as InlineFormat;
    plain(cursor, index);
    result.push(...formattedCharacters(match[0].slice(2, -2), offset + index + 2, [...formats, marker]));
    cursor = index + match[0].length;
  }
  plain(cursor, value.length);
  return result;
}

export function inlineSelectionFormats(value: string, start: number, end: number) {
  const selection = formattedCharacters(value).filter((character) => character.offset >= start && character.offset < end && character.value !== "\n");
  return {
    bold: selection.length > 0 && selection.every((character) => character.formats.includes("**")),
    highlight: selection.length > 0 && selection.every((character) => character.formats.includes("==")),
  };
}

export function toggleInlineFormat(value: string, start: number, end: number, marker: InlineFormat) {
  const selected = formattedCharacters(value).filter((character) => character.offset >= start && character.offset < end && character.value !== "\n");
  if (!selected.length) return { value, start, end };
  const remove = selected.every((character) => character.formats.includes(marker));
  let offset = 0;
  let output = "";
  let selectionStart = -1;
  let selectionEnd = -1;
  for (const line of value.split("\n")) {
    const characters = formattedCharacters(line, offset);
    const inSelection = (character: FormattedCharacter) => character.offset >= start && character.offset < end;
    if (!characters.some(inSelection)) {
      output += line;
    } else {
      let open: InlineFormat[] = [];
      for (const character of characters) {
        const included = inSelection(character);
        const formats = included ? remove ? character.formats.filter((format) => format !== marker)
          : [...new Set([...character.formats, marker])] : character.formats;
        const next: InlineFormat[] = (["**", "=="] as const).filter((format) => formats.includes(format));
        let common = 0;
        while (common < open.length && common < next.length && open[common] === next[common]) common++;
        output += open.slice(common).reverse().join("") + next.slice(common).join("");
        open = next;
        if (included && selectionStart === -1) selectionStart = output.length;
        output += character.value;
        if (included) selectionEnd = output.length;
      }
      output += open.reverse().join("");
    }
    offset += line.length + 1;
    if (offset <= value.length) output += "\n";
  }
  return { value: output, start: selectionStart, end: selectionEnd };
}

export function stripMotionMarkup(value: string) {
  return value
    .replace(HIGHLIGHT_PATTERN, "$1")
    .replace(BOLD_PATTERN, "$1")
    .replace(REVIEW_MARKER_PATTERN, "")
    .replace(/\s*\n+\s*/g, " ")
    .replace(/ {2,}/g, " ")
    .trim();
}

export function extractFirstNumber(value: string, fallback = 0) {
  const match = stripMotionMarkup(value).match(/\d+/);
  return match ? Number(match[0]) : fallback;
}

export function splitHighlights(value: string) {
  const parts: Array<{ value: string; highlighted: boolean }> = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  const pattern = new RegExp(HIGHLIGHT_PATTERN.source, "g");

  while ((match = pattern.exec(value))) {
    if (match.index > cursor) parts.push({ value: value.slice(cursor, match.index), highlighted: false });
    parts.push({ value: match[1], highlighted: true });
    cursor = match.index + match[0].length;
  }
  if (cursor < value.length) parts.push({ value: value.slice(cursor), highlighted: false });
  return parts.length ? parts : [{ value, highlighted: false }];
}
