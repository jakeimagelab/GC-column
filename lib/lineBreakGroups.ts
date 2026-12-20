const OPEN_PAREN = /[([（]/;
const CLOSE_PAREN = /[)\]）]/;
const MAX_GROUP_LENGTH = 18;

// Splits text into word groups that should never break across a line on
// narrow screens: parenthetical runs, short (<=2 char) particles glued to
// the next word, and the final two words. Every group carries its own
// trailing whitespace (which may be a space, a run of spaces, or a literal
// "\n" from an author line break), so computeLineGroups(text).join("")
// always reconstructs `text` exactly, whitespace included. Gluing never
// crosses a separator containing "\n" - an author's intentional
// paragraph-internal line break is never bridged with nowrap.
export function computeLineGroups(text: string): string[] {
  const tokens = text.split(/(\s+)/);
  const words: string[] = [];
  const seps: string[] = [];
  for (let i = 0; i < tokens.length; i += 2) {
    words.push(tokens[i]);
    seps.push(tokens[i + 1] ?? "");
  }

  const canGlueAfter = (index: number) => index >= 0 && index < words.length - 1 && !seps[index].includes("\n");
  const sliceWords = (start: number, end: number) => {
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

    if (end === i && words[i].length <= 2 && canGlueAfter(i)) {
      const length = words[i].length + seps[i].length + words[i + 1].length;
      if (length <= MAX_GROUP_LENGTH) end = i + 1;
    }

    groups.push({ start: i, end });
    i = end + 1;
  }

  if (groups.length >= 2) {
    const last = groups[groups.length - 1];
    const secondLast = groups[groups.length - 2];
    if (canGlueAfter(secondLast.end)) {
      const combined = sliceWords(secondLast.start, last.end);
      if (combined.length <= MAX_GROUP_LENGTH) groups.splice(groups.length - 2, 2, { start: secondLast.start, end: last.end });
    }
  }

  return groups.map((group) => {
    const trailingSep = group.end < words.length - 1 ? seps[group.end] : "";
    return sliceWords(group.start, group.end) + trailingSep;
  });
}
