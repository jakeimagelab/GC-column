// Splits a sentence into "clauses" (구절): after a comma, or after an 어절
// ending in a connective/continuing suffix. Each returned clause keeps its
// own trailing whitespace, so computeClauseBreaks(sentence).join("") always
// reconstructs `sentence` exactly. A clause break is never placed inside an
// open **bold** or ==highlight== span.
const MIN_CLAUSE_LENGTH = 8;
const CLAUSE_ENDINGS = ["아니라", "지만", "니까", "는데", "듯이", "이라", "며", "면", "서", "고", "라"];

function endsClause(word: string): boolean {
  const withoutMarkers = word.replace(/(?:\*\*|==)+$/, "");
  const core = withoutMarkers.replace(/[,.!?]+$/, "");
  if (withoutMarkers !== core) return true; // trailing comma/period (markers aside) already ends the clause
  return CLAUSE_ENDINGS.some((suffix) => core.length >= suffix.length && core.endsWith(suffix));
}

function openSpanParity(text: string, upTo: number): boolean {
  const slice = text.slice(0, upTo);
  const bold = (slice.match(/\*\*/g) ?? []).length;
  const highlight = (slice.match(/==/g) ?? []).length;
  return bold % 2 === 1 || highlight % 2 === 1; // true = currently inside an open span
}

function insideBracket(text: string, upTo: number): boolean {
  let depth = 0;
  for (let i = 0; i < upTo; i++) {
    if (/[([（]/.test(text[i])) depth++;
    else if (/[)\]）]/.test(text[i])) depth = Math.max(0, depth - 1);
  }
  return depth > 0;
}

export function computeClauseBreaks(sentence: string): string[] {
  const tokens = sentence.split(/(\s+)/);
  const words: string[] = [];
  const seps: string[] = [];
  for (let i = 0; i < tokens.length; i += 2) {
    words.push(tokens[i]);
    seps.push(tokens[i + 1] ?? "");
  }

  let offset = 0;
  const wordEnd: number[] = words.map((word, i) => {
    offset += word.length;
    const end = offset;
    offset += seps[i].length;
    return end;
  });

  const cuts = new Set<number>();
  for (let i = 0; i < words.length - 1; i++) {
    if (endsClause(words[i]) && !openSpanParity(sentence, wordEnd[i]) && !insideBracket(sentence, wordEnd[i])) cuts.add(i);
  }

  const clauses: { start: number; end: number }[] = [];
  let start = 0;
  let length = 0;
  for (let i = 0; i < words.length; i++) {
    length += words[i].length;
    const isLast = i === words.length - 1;
    if ((cuts.has(i) || isLast) && (length >= MIN_CLAUSE_LENGTH || isLast)) {
      clauses.push({ start, end: i });
      start = i + 1;
      length = 0;
    }
  }

  // A final clause under the minimum merges into the previous one.
  if (clauses.length >= 2) {
    const last = clauses[clauses.length - 1];
    const lastLength = sliceWords(words, seps, last.start, last.end).replace(/\s/g, "").length;
    if (lastLength < MIN_CLAUSE_LENGTH) {
      const prev = clauses[clauses.length - 2];
      clauses.splice(clauses.length - 2, 2, { start: prev.start, end: last.end });
    }
  }

  return clauses.map((clause) => sliceWords(words, seps, clause.start, clause.end));
}

function sliceWords(words: string[], seps: string[], start: number, end: number): string {
  let out = "";
  for (let k = start; k <= end; k++) {
    out += words[k];
    out += seps[k];
  }
  return out;
}

// Within a single clause, glues word groups that must never break across a
// line: bracketed runs, particles that attach to the previous word, short
// modifiers that attach to the next word, and respects a 14-char cap. The
// trailing separator after a group is returned SEPARATELY from its text so a
// caller can place it outside any no-break wrapper - rendering the
// separator *inside* a nowrap span is what caused lines to stop breaking
// between consecutive glued groups (production bug, ~78 paragraphs).
export type NbGroup = { text: string; sep: string; glued: boolean };

const OPEN_PAREN = /[([（]/;
const CLOSE_PAREN = /[)\]）]/;
const MAX_GROUP_LENGTH = 14;
const ATTACH_PREVIOUS = new Set(["처럼", "게", "것", "거", "수", "때", "데", "듯", "뿐", "만큼", "대로", "입니다", "이다", "같은", "중", "등"]);
const ATTACH_NEXT = new Set(["이", "그", "저", "두", "한", "더", "잘", "꼭"]);

function bareWord(word: string): string {
  return word.replace(/[,.!?]+$/, "");
}

export function computeLineGroups(text: string): NbGroup[] {
  const tokens = text.split(/(\s+)/);
  const words: string[] = [];
  const seps: string[] = [];
  for (let i = 0; i < tokens.length; i += 2) {
    words.push(tokens[i]);
    seps.push(tokens[i + 1] ?? "");
  }
  // A caller's trailing/leading whitespace (e.g. a clause's own separator
  // after the last word) produces an empty leading/trailing "word" - drop it
  // rather than emit a whitespace-only group.
  if (words.length && words[words.length - 1] === "") { words.pop(); seps.pop(); }
  if (words.length && words[0] === "") { words.shift(); seps.shift(); }
  if (!words.length) return [];

  const canGlueAfter = (index: number) => index >= 0 && index < words.length - 1 && !seps[index].includes("\n");
  const sliceWordsOnly = (start: number, end: number) => {
    let out = "";
    for (let k = start; k <= end; k++) {
      out += words[k];
      if (k < end) out += seps[k];
    }
    return out;
  };

  const groups: { start: number; end: number }[] = [];
  let i = 0;
  while (i < words.length) {
    let end = i;

    if (OPEN_PAREN.test(words[i]) && !CLOSE_PAREN.test(words[i])) {
      let j = i;
      let length = words[i].length;
      while (canGlueAfter(j) && length <= MAX_GROUP_LENGTH) {
        j++;
        length += seps[j - 1].length + words[j].length;
        if (CLOSE_PAREN.test(words[j])) { end = j; break; }
      }
    }

    if (end === i && ATTACH_NEXT.has(bareWord(words[i])) && canGlueAfter(i)) {
      const length = words[i].length + seps[i].length + words[i + 1].length;
      if (length <= MAX_GROUP_LENGTH) end = i + 1;
    }

    if (end === i && i > 0 && ATTACH_PREVIOUS.has(bareWord(words[i])) && canGlueAfter(i - 1)) {
      const prev = groups.at(-1);
      if (prev && prev.end === i - 1) {
        const candidateLength = sliceWordsOnly(prev.start, prev.end).length + seps[prev.end].length + words[i].length;
        if (candidateLength <= MAX_GROUP_LENGTH) {
          groups[groups.length - 1] = { start: prev.start, end: i };
          i += 1;
          continue;
        }
      }
    }

    groups.push({ start: i, end });
    i = end + 1;
  }

  return groups.map((group) => ({
    text: sliceWordsOnly(group.start, group.end),
    sep: seps[group.end] ?? "",
    glued: group.end > group.start,
  }));
}

// Meaning units (의미 단위) of one stored line, for blocks whose stored line
// breaks are kept as written (the column compare box). The line stays whole
// when it fits; otherwise it wraps only between these units. A unit ends
// after a comma (a following 또는/혹은/그리고/및 stays with it), after a
// sentence end, or after an 어절 ending a phrase (topic/adnominal 는·은,
// 도, or a connective ending). Every unit has at least 5 letters, and the
// last unit is never a lone short word, so no line holds a stray word or two.
const SEGMENT_CONJUNCTIONS = new Set(["또는", "혹은", "그리고", "및"]);
const SEGMENT_ENDINGS = [...CLAUSE_ENDINGS, "는", "은", "도"];
const MIN_SEGMENT_LETTERS = 5;

function letters(text: string): number {
  return text.replace(/\[(?:광고\s*검토|원장\s*확인)\]/g, "").replace(/\s|\*\*|==/g, "").length;
}

export function computeMeaningSegments(line: string): string[] {
  const words = line.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return words.length ? [words.join(" ")] : [];
  const offsets: number[] = [];
  let offset = 0;
  for (const word of words) { offset += word.length; offsets.push(offset); offset += 1; }
  const joined = words.join(" ");
  const bare = (word: string) => word.replace(/(?:\*\*|==)+$/, "").replace(/[,.!?]+$/, "");
  const canCut = (index: number) => !openSpanParity(joined, offsets[index]) && !insideBracket(joined, offsets[index]);
  const isCandidate = (index: number) => {
    const word = words[index].replace(/(?:\*\*|==)+$/, "");
    const next = words[index + 1] ? bare(words[index + 1]) : "";
    if (/,$/.test(word)) return !SEGMENT_CONJUNCTIONS.has(next);
    if (/[.!?]$/.test(word)) return true;
    if (SEGMENT_CONJUNCTIONS.has(bare(word)) && index > 0 && /,(?:\*\*|==)*$/.test(words[index - 1])) return true;
    return SEGMENT_ENDINGS.some((suffix) => bare(word).endsWith(suffix));
  };

  const segments: string[] = [];
  let start = 0;
  for (let i = 0; i < words.length - 1; i++) {
    if (!isCandidate(i) || !canCut(i)) continue;
    const segment = words.slice(start, i + 1).join(" ");
    const rest = words.slice(i + 1);
    const restLetters = letters(rest.join(""));
    if (letters(segment) < MIN_SEGMENT_LETTERS || restLetters < MIN_SEGMENT_LETTERS || (rest.length < 2 && restLetters < 6)) continue;
    segments.push(segment);
    start = i + 1;
  }
  segments.push(words.slice(start).join(" "));
  return segments;
}
