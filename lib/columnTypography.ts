import type { Column, ColumnArticleSection, ColumnTextStyle } from "@/content/types";

// Formatting is data, not markup: it must never enter medical text or SEO.
export function cleanTextStyle(value: unknown): ColumnTextStyle | undefined {
  if (!value || typeof value !== "object") return;
  const input = value as ColumnTextStyle;
  const style: ColumnTextStyle = {};
  if (input.font === "sans" || input.font === "serif") style.font = input.font;
  if (typeof input.size === "number" && Number.isFinite(input.size) && input.size >= 12 && input.size <= 56) style.size = input.size;
  if (input.align && ["left", "center", "right", "justify"].includes(input.align)) style.align = input.align;
  if (typeof input.letterSpacing === "number" && Number.isFinite(input.letterSpacing) && input.letterSpacing >= -.05 && input.letterSpacing <= .1) style.letterSpacing = input.letterSpacing;
  if (typeof input.lineHeight === "number" && Number.isFinite(input.lineHeight) && input.lineHeight >= 1.2 && input.lineHeight <= 2.4) style.lineHeight = input.lineHeight;
  if (input.weight === "normal" || input.weight === "bold") style.weight = input.weight;
  if (input.fitLine === true) style.fitLine = true;
  return Object.keys(style).length ? style : undefined;
}

export function cleanBodyStyles(value: unknown, length: number): (ColumnTextStyle | null)[] | undefined {
  if (!Array.isArray(value)) return;
  const styles = Array.from({ length }, (_, index) => cleanTextStyle(value[index]) ?? null);
  return styles.some(Boolean) ? styles : undefined;
}

type BodyOwner = { body: string[]; bodyStyles?: (ColumnTextStyle | null)[] };
export function bodyOwner(column: Column, path: string): BodyOwner | undefined {
  if (path === "shortAnswer.body") return column.shortAnswer;
  const match = /^sections\.(\d+)\.body$/.exec(path);
  const section = match ? column.sections[Number(match[1])] : undefined;
  return section && section.kind !== "image" ? section : undefined;
}

export function supportsTypography(path: string) {
  return /^(?:title|shortAnswer\.title|shortAnswer\.body\.\d+|sections\.\d+\.(?:heading|lead|body\.\d+))$/.test(path);
}

export function getTypography(column: Column, path: string): ColumnTextStyle | undefined {
  if (path === "title") return column.titleStyle;
  if (path === "shortAnswer.title") return column.shortAnswer?.titleStyle;
  const body = /^(.*\.body)\.(\d+)$/.exec(path);
  if (body) return bodyOwner(column, body[1])?.bodyStyles?.[Number(body[2])] ?? undefined;
  const match = /^sections\.(\d+)\.(heading|lead)$/.exec(path);
  const section = match ? column.sections[Number(match[1])] : undefined;
  return section && section.kind !== "image" ? (match![2] === "heading" ? section.headingStyle : section.leadStyle) : undefined;
}

export function setTypography(column: Column, path: string, style: ColumnTextStyle | undefined) {
  const clean = cleanTextStyle(style);
  if (path === "title") { column.titleStyle = clean; return; }
  if (path === "shortAnswer.title" && column.shortAnswer) { column.shortAnswer.titleStyle = clean; return; }
  const body = /^(.*\.body)\.(\d+)$/.exec(path);
  if (body) {
    const owner = bodyOwner(column, body[1]);
    const index = Number(body[2]);
    if (!owner || index >= owner.body.length) return;
    const styles = Array.from({ length: owner.body.length }, (_, i) => owner.bodyStyles?.[i] ?? null);
    styles[index] = clean ?? null;
    owner.bodyStyles = cleanBodyStyles(styles, owner.body.length);
    return;
  }
  const match = /^sections\.(\d+)\.(heading|lead)$/.exec(path);
  const section = match ? column.sections[Number(match[1])] : undefined;
  if (section && section.kind !== "image") {
    if (match![2] === "heading") section.headingStyle = clean;
    else section.leadStyle = clean;
  }
}

export function spliceBody(owner: BodyOwner, start: number, remove: number, values: string[], suppliedStyles?: (ColumnTextStyle | null)[]) {
  const styles = Array.from({ length: owner.body.length }, (_, i) => owner.bodyStyles?.[i] ?? null);
  const old = owner.body.slice(start, start + remove);
  // Match unchanged paragraphs first, then inherit formatting for modified or
  // split paragraphs. Insertions/deletions shift the existing style array.
  const used = new Set<number>();
  const replacement = suppliedStyles ?? values.map((value, index) => {
    const match = old.findIndex((item, i) => item === value && !used.has(i));
    if (match >= 0) { used.add(match); return styles[start + match]; }
    return remove ? styles[start + Math.min(index, remove - 1)] ?? null : null;
  });
  owner.body.splice(start, remove, ...values);
  styles.splice(start, remove, ...replacement);
  owner.bodyStyles = cleanBodyStyles(styles, owner.body.length);
}

export type BodyPosition = { path: string; index: number };

export type EditHistory = { past: Column[]; future: Column[]; group?: string; at: number };
export function recordEdit(history: EditHistory, previous: Column, group?: string, now = Date.now()) {
  if (!group || group !== history.group || now - history.at > 650 || history.future.length) {
    history.past.push(previous);
    if (history.past.length > 60) history.past.shift();
  }
  history.future = []; history.group = group; history.at = now;
}
export function stepEdit(history: EditHistory, current: Column, direction: "undo" | "redo") {
  const source = direction === "undo" ? history.past : history.future;
  const next = source.pop();
  if (!next) return;
  (direction === "undo" ? history.future : history.past).push(current);
  history.group = undefined;
  return next;
}

export function moveBodyBlock(column: Column, from: BodyPosition, to: BodyPosition) {
  const source = bodyOwner(column, from.path), target = bodyOwner(column, to.path);
  if (!source || !target || from.index < 0 || from.index >= source.body.length || to.index < 0 || to.index > target.body.length) return false;
  if (source === target && (to.index === from.index || to.index === from.index + 1)) return false;
  const value = source.body[from.index];
  const image = /^!\[[^\]]*\]\(([^)]+)\)$/.exec(value);
  if (image && (!from.path.startsWith("sections.") || !to.path.startsWith("sections."))) return false;
  const style = source.bodyStyles?.[from.index] ?? null;
  if (image && source !== target) {
    const a = source as ColumnArticleSection, b = target as ColumnArticleSection;
    const metadata = a.inlineFigures?.find((item) => item.src === image[1]);
    if (metadata && !b.inlineFigures?.some((item) => item.src === image[1])) b.inlineFigures = [...(b.inlineFigures ?? []), metadata];
  }
  spliceBody(source, from.index, 1, []);
  if (image && source !== target && !source.body.some((line) => line.includes(`](${image[1]})`))) {
    const section = source as ColumnArticleSection;
    section.inlineFigures = section.inlineFigures?.filter((item) => item.src !== image[1]);
  }
  spliceBody(target, to.index - Number(source === target && from.index < to.index), 0, [value], [style]);
  return true;
}

export function typographyCss(value?: ColumnTextStyle) {
  const style = cleanTextStyle(value);
  if (!style) return undefined;
  return {
    fontFamily: style.font === "serif" ? "var(--webzine-serif, var(--font-magazine))" : style.font === "sans" ? "var(--font-sans)" : undefined,
    fontSize: style.size === undefined ? undefined : `clamp(12px, calc(${style.size}px * var(--editor-type-scale, 1)), ${style.size}px)`,
    textAlign: style.align,
    letterSpacing: style.letterSpacing === undefined ? undefined : `${style.letterSpacing}em`,
    lineHeight: style.lineHeight,
    fontWeight: style.weight === "bold" ? 700 : style.weight === "normal" ? 400 : undefined,
  } as const;
}
