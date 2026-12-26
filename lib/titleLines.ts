// Line layout for column titles (the hero <h1> and the short-answer <h2>).
//
// A title is split into phrase lines (구절 줄) that always start on a new
// line: after an explicit line break, or after a comma / question mark /
// exclamation mark outside brackets that is followed by a space. Each phrase
// line is then split into no-break chunks, rendered as white-space:nowrap
// spans. When a phrase line is wider than the screen it can only wrap between
// chunks, and every chunk after the first holds at least two 어절, so a
// single word ("차이," etc.) is never left alone on a line at any width.
//
// A title whose breaks were set by hand (manual) has only its explicit line
// breaks as line ends; its lines are chunked the same way.
//
// The text is never rewritten: joining every chunk's text and separator and
// every line's separator gives back the original title exactly.

export type TitleChunk = { text: string; sep: string };
export type TitleLine = { chunks: TitleChunk[]; sep: string };

const OPEN = /[([（［{「『【]/;
const CLOSE = /[)\]）］}」』】]/;
const LINE_END = /[,，?？!！]/;
const LINE_END_TAIL = /[,，?？!！.…"'”’」』]/;

// Words that read as part of the previous word ("시술 후", "궁금한 점") never
// start a chunk; words that modify the next one ("어떤 시술", "잘 맞을까")
// never end one.
const ATTACH_PREVIOUS = new Set(["후", "전", "중", "때", "것", "거", "수", "데", "뿐", "만큼", "대로", "처럼", "등", "점", "입니다", "이다"]);
const ATTACH_NEXT = new Set(["이", "그", "저", "두", "한", "더", "잘", "꼭", "안", "못", "왜", "몇", "각", "어떤", "어느", "무슨", "이런", "그런", "저런"]);

// Widest chunk that still fits the narrowest supported screen (320px wide,
// 20px gutters) at the mobile title size, in em.
const MAX_CHUNK_EM = 9.5;
const MAX_ENUMERATED_WORDS = 16;

function bare(word: string) {
  return word.replace(/[,，.?？!！…"'”’」』)）\]]+$/, "").replace(/^[("'“‘「『（[]+/, "");
}

// Approximate rendered width in em for the serif title face.
export function titleWidth(text: string): number {
  let width = 0;
  for (const character of text) {
    if (/\s/.test(character)) width += 0.28;
    else if (/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af\u3040-\u30ff\u4e00-\u9fff]/.test(character)) width += 0.93;
    else if (/[A-Z]/.test(character)) width += 0.68;
    else if (/[a-z0-9]/.test(character)) width += 0.55;
    else if (/[,.?!:;'"·…，？！()（）[\]]/.test(character)) width += 0.32;
    else width += 0.6;
  }
  return width;
}

function wordCount(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function splitPhraseLines(title: string, manual: boolean): { text: string; sep: string }[] {
  const lines: { text: string; sep: string }[] = [];
  let depth = 0;
  let start = 0;
  let index = 0;
  while (index < title.length) {
    const character = title[index];
    if (OPEN.test(character)) depth++;
    else if (CLOSE.test(character)) depth = Math.max(0, depth - 1);
    let cut = -1;
    if (character === "\n") cut = index;
    else if (!manual && !depth && LINE_END.test(character)) {
      cut = index + 1;
      while (cut < title.length && LINE_END_TAIL.test(title[cut])) cut++;
      if (cut < title.length && !/\s/.test(title[cut])) cut = -1;
    }
    if (cut >= 0) {
      let end = cut;
      while (end < title.length && /\s/.test(title[end])) end++;
      if (end < title.length && title.slice(start, cut).trim()) {
        lines.push({ text: title.slice(start, cut), sep: title.slice(cut, end) });
        start = end;
        index = end;
        continue;
      }
    }
    index++;
  }
  const rest = title.slice(start);
  const trimmed = rest.replace(/\s+$/, "");
  if (trimmed || !lines.length) lines.push({ text: trimmed, sep: rest.slice(trimmed.length) });
  else lines[lines.length - 1].sep += rest;
  return lines;
}

// A phrase line made of one word would sit alone on its own line: it joins
// the next phrase line, or the previous one when it is the last.
function mergeSingleWordLines(lines: { text: string; sep: string }[]) {
  const merged = [...lines];
  for (let index = 0; index < merged.length && merged.length > 1;) {
    if (wordCount(merged[index].text) > 1) { index++; continue; }
    if (index < merged.length - 1) {
      const next = merged[index + 1];
      merged.splice(index, 2, { text: merged[index].text + merged[index].sep + next.text, sep: next.sep });
    } else {
      const previous = merged[index - 1];
      merged.splice(index - 1, 2, { text: previous.text + previous.sep + merged[index].text, sep: merged[index].sep });
      index--;
    }
  }
  return merged;
}

function chunkLine(text: string): TitleChunk[] {
  const tokens = text.split(/(\s+)/);
  const words: string[] = [];
  const seps: string[] = [];
  for (let index = 0; index < tokens.length; index += 2) {
    words.push(tokens[index]);
    seps.push(tokens[index + 1] ?? "");
  }
  // Leading whitespace stays with the first word so nothing is dropped.
  if (words.length > 1 && words[0] === "") {
    words.shift();
    words[0] = seps.shift() + words[0];
  }
  const n = words.length;
  const slice = (from: number, to: number) => words.slice(from, to + 1).map((word, offset) => offset < to - from ? word + seps[from + offset] : word).join("");
  if (n <= 2 || n > MAX_ENUMERATED_WORDS) {
    if (n <= 2) return [{ text, sep: "" }];
    const pairs: TitleChunk[] = [];
    for (let from = 0; from < n; from += 2) {
      const to = Math.min(n - 1, from + (n - from === 3 ? 2 : 1));
      pairs.push({ text: slice(from, to), sep: to < n - 1 ? seps[to] : "" });
      from = to - 1;
    }
    return pairs;
  }

  let depth = 0;
  const allowed: number[] = [];
  for (let index = 0; index < n - 1; index++) {
    for (const character of words[index]) {
      if (OPEN.test(character)) depth++;
      else if (CLOSE.test(character)) depth = Math.max(0, depth - 1);
    }
    if (!depth && !ATTACH_NEXT.has(bare(words[index])) && !ATTACH_PREVIOUS.has(bare(words[index + 1]))) allowed.push(index);
  }

  const widths = words.map(titleWidth);
  const sepWidth = seps.map(titleWidth);
  const chunkWidth = (from: number, to: number) => {
    let width = 0;
    for (let index = from; index <= to; index++) width += widths[index] + (index < to ? sepWidth[index] : 0);
    return width;
  };

  const best = (strict: boolean) => {
    let result: { cuts: number[]; max: number; count: number } | null = null;
    for (let mask = 0; mask < 1 << allowed.length; mask++) {
      const cuts = allowed.filter((_, bit) => mask & (1 << bit));
      let from = 0;
      let max = 0;
      let valid = true;
      for (const [position, end] of [...cuts, n - 1].entries()) {
        if (strict && position > 0 && end - from < 1) { valid = false; break; }
        max = Math.max(max, chunkWidth(from, end));
        from = end + 1;
      }
      if (!valid) continue;
      const count = cuts.length + 1;
      if (!result || max < result.max - 1e-6 || (Math.abs(max - result.max) <= 1e-6 && count < result.count)) result = { cuts, max, count };
    }
    return result;
  };

  const strict = best(true);
  const chosen = strict && strict.max <= MAX_CHUNK_EM ? strict : best(false) ?? strict;
  const cuts = chosen?.cuts ?? [];
  const chunks: TitleChunk[] = [];
  let from = 0;
  for (const end of [...cuts, n - 1]) {
    chunks.push({ text: slice(from, end), sep: end < n - 1 ? seps[end] : "" });
    from = end + 1;
  }
  return chunks;
}

export function titleLines(title: string, manual = false): TitleLine[] {
  return mergeSingleWordLines(splitPhraseLines(title, manual)).map((line) => ({ chunks: chunkLine(line.text), sep: line.sep }));
}
