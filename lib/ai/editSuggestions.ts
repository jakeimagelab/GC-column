import { paragraphBreakSuggestions } from "@/lib/columnEditorDoc";
import { spacingSuggestions } from "@/lib/adminColumns";

export type ParagraphSuggestion = { paragraph: number; offset: number };
export type SpacingEdit = { paragraph: number; start: number; end: number; replacement: string };
export type EditSuggestions = { breaks: ParagraphSuggestion[]; spacing: SpacingEdit[] };
export type EditReview = { paragraphs: string[]; suggestions: EditSuggestions };

const spaces = /[ \t]/g;

// Return only edits to whitespace, preserving all non-whitespace code units
// and the existing ProseMirror marks on those characters.
export function whitespaceChanges(before: string, after: string): { from: number; to: number; text: string }[] | null {
  if (/[\r\n]/.test(before + after) || before.replace(spaces, "") !== after.replace(spaces, "")) return null;
  const edits: { from: number; to: number; text: string }[] = [];
  let left = 0, right = 0;
  while (left < before.length || right < after.length) {
    const from = left, start = right;
    while (left < before.length && /[ \t]/.test(before[left])) left++;
    while (right < after.length && /[ \t]/.test(after[right])) right++;
    if (before.slice(from, left) !== after.slice(start, right)) edits.push({ from, to: left, text: after.slice(start, right) });
    left++; right++;
  }
  return edits.reverse();
}

export function validatedEditSuggestions(paragraphs: string[], value: EditSuggestions): EditSuggestions {
  const breaks = value.breaks.map(item => {
    const text = paragraphs[item.paragraph];
    if (!text || !Number.isInteger(item.offset) || item.offset <= 0 || item.offset >= text.length || !/[.!?。！？]["”’')\]]*\s+$/.test(text.slice(0, item.offset)) || !text.slice(item.offset).trim() || /^\s/.test(text.slice(item.offset))) throw new Error("Invalid paragraph boundary");
    return item;
  });
  const spacing = value.spacing.map(item => {
    const text = paragraphs[item.paragraph];
    if (!text || !Number.isInteger(item.start) || !Number.isInteger(item.end) || item.start < 0 || item.end > text.length || item.start >= item.end || item.replacement.length > 300 || item.end - item.start > 300) throw new Error("Invalid spacing range");
    const edits = whitespaceChanges(text.slice(item.start, item.end), item.replacement);
    if (!edits?.length) throw new Error("Only spacing edits are allowed");
    return item;
  });
  return { breaks: [...new Map(breaks.map(item => [`${item.paragraph}:${item.offset}`, item])).values()], spacing: [...new Map(spacing.map(item => [`${item.paragraph}:${item.start}:${item.end}`, item])).values()] };
}

export function ruleEditSuggestions(paragraphs: string[]): EditSuggestions {
  const breaks = paragraphs.flatMap((text, paragraph) => paragraphBreakSuggestions(text).map(offset => ({ paragraph, offset })));
  const spacing = paragraphs.flatMap((value, paragraph) => {
    const rules = spacingSuggestions([{ path: String(paragraph), label: "본문", value }]);
    return [...new Set(rules.map(rule => rule.before))].flatMap(before => {
      const after = rules.find(rule => rule.before === before)!.after;
      if (!whitespaceChanges(before, after)?.length) return [];
      const matches: SpacingEdit[] = [];
      for (let start = value.indexOf(before); start >= 0; start = value.indexOf(before, start + before.length)) matches.push({ paragraph, start, end: start + before.length, replacement: after });
      return matches;
    });
  });
  return { breaks: breaks.slice(0, 60), spacing: spacing.slice(0, 100) };
}

// Keep the remaining proposals usable after an explicitly accepted change.
// Overlapping edits are discarded rather than guessed against modified text.
export function reviewAfterApply(review: EditReview, applied: ParagraphSuggestion | SpacingEdit): EditReview {
  const paragraphs = [...review.paragraphs];
  const index = applied.paragraph;
  const original = paragraphs[index];
  let breaks: ParagraphSuggestion[];
  let spacing: SpacingEdit[];
  if ("offset" in applied) {
    paragraphs.splice(index, 1, original.slice(0, applied.offset), original.slice(applied.offset));
    breaks = review.suggestions.breaks.flatMap(item => {
      if (item.paragraph !== index) return [{ ...item, paragraph: item.paragraph + Number(item.paragraph > index) }];
      if (item.offset === applied.offset) return [];
      return [item.offset < applied.offset ? item : { paragraph: index + 1, offset: item.offset - applied.offset }];
    });
    spacing = review.suggestions.spacing.flatMap(item => {
      if (item.paragraph !== index) return [{ ...item, paragraph: item.paragraph + Number(item.paragraph > index) }];
      if (item.end <= applied.offset) return [item];
      if (item.start >= applied.offset) return [{ ...item, paragraph: index + 1, start: item.start - applied.offset, end: item.end - applied.offset }];
      return [];
    });
  } else {
    const delta = applied.replacement.length - (applied.end - applied.start);
    paragraphs[index] = original.slice(0, applied.start) + applied.replacement + original.slice(applied.end);
    breaks = review.suggestions.breaks.flatMap(item => {
      if (item.paragraph !== index || item.offset <= applied.start) return [item];
      return item.offset >= applied.end ? [{ ...item, offset: item.offset + delta }] : [];
    });
    spacing = review.suggestions.spacing.flatMap(item => {
      if (item.paragraph !== index || item.end <= applied.start) return [item];
      return item.start >= applied.end ? [{ ...item, start: item.start + delta, end: item.end + delta }] : [];
    });
  }
  return { paragraphs, suggestions: {
    breaks: breaks.filter(item => { try { validatedEditSuggestions(paragraphs, { breaks: [item], spacing: [] }); return true; } catch { return false; } }),
    spacing: spacing.filter(item => { try { validatedEditSuggestions(paragraphs, { breaks: [], spacing: [item] }); return true; } catch { return false; } }),
  } };
}
