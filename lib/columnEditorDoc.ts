import type { Column, ColumnArticleSection, ColumnFigureImage, ColumnTextStyle, ColumnFaq } from "@/content/types";
import type { JSONContent } from "@tiptap/core";
import { formattedCharacters } from "@/lib/motion";
import { figureMarker, inlineColumnImage, normalizeColumnLayout } from "@/lib/columnWebzine";
import { checkedCropDetails } from "@/lib/columnCrop";
import { cleanTextStyle } from "@/lib/columnTypography";

export type ColumnEditorDoc = JSONContent;
type A = Record<string, unknown>;
const clone = <T>(value: T): T => structuredClone(value);
const attrs = (node: JSONContent): A => node.attrs ?? {};
const children = (node: JSONContent) => node.content ?? [];
const str = (value: unknown) => typeof value === "string" ? value : "";
const same = (a: unknown, b: unknown) => {
  const stable = (value: unknown): string => JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
  return stable(a) === stable(b);
};
export const EDITOR_NODE_TYPES = ["columnTitle", "sectionHeader", "paragraph", "lead", "pullQuote", "shortAnswerTitle", "summaryPoint", "answerNote", "columnFigure", "comparisonTable", "twoCards", "calloutCard", "columnFaq", "columnDivider", "shortAnswerBox", "summaryBox", "columnSection", "bulletList", "orderedList", "listItem", "blockquote", "heading", "text", "hardBreak", "doc"] as const;
const markNames = new Set(["bold", "italic", "underline", "highlight", "link", "accent", "leadEmphasis", "strike", "code"]);

// A section body line holding only this marker is a divider (구분선).
export const COLUMN_DIVIDER = "---";

export function safeHref(value: unknown): string | undefined {
  return typeof value === "string" && (/^\/(?!\/)/.test(value) || /^https?:\/\//i.test(value) || /^mailto:/i.test(value)) && !/[\\\u0000-\u0020\u007f]/.test(value) ? value : undefined;
}

function markList(marks: JSONContent["marks"] = []): NonNullable<JSONContent["marks"]> {
  return marks.flatMap(mark => {
    if (!markNames.has(mark.type)) return [];
    if (mark.type === "link") {
      const href = safeHref(mark.attrs?.href);
      return href ? [{ type: "link", attrs: { href } }] : [];
    }
    return [{ type: mark.type }];
  }).sort((a, b) => a.type.localeCompare(b.type));
}

export function canonicalInline(nodes: JSONContent[]): JSONContent[] {
  const output: JSONContent[] = [];
  for (const node of nodes) {
    if (node.type === "hardBreak") { output.push({ type: "hardBreak" }); continue; }
    if (node.type !== "text" || !node.text) continue;
    const marks = markList(node.marks);
    const last = output.at(-1);
    if (last?.type === "text" && same(last.marks ?? [], marks)) last.text += node.text;
    else output.push({ type: "text", text: node.text, ...(marks.length ? { marks } : {}) });
  }
  return output;
}

export function sourceToInline(raw: string, plain = false): JSONContent[] {
  const chars = plain ? Array.from(raw).map(value => ({ value, formats: [] as string[] })) : formattedCharacters(raw);
  return canonicalInline(chars.map(character => character.value === "\n" ? { type: "hardBreak" } : ({
    type: "text", text: character.value,
    marks: character.formats.map(format => ({ type: format === "**" ? "bold" : "highlight" })),
  })));
}

export function inlineText(nodes: JSONContent[]): string {
  return nodes.map(node => node.type === "hardBreak" ? "\n" : node.type === "text" ? node.text ?? "" : inlineText(children(node))).join("");
}

// Keep byte-identical legacy formatting whenever the editor didn't change
// text or legacy emphasis. Additional marks live in editorDoc, not in source.
export function inlineToSource(node: JSONContent, plain = false): string {
  const raw = str(attrs(node).raw);
  const normalized = canonicalInline(children(node));
  const legacy = canonicalInline(normalized.map(n => ({ ...n, marks: n.marks?.filter(m => m.type === "bold" || m.type === "highlight") })));
  if (plain ? inlineText(normalized) === raw : same(legacy, sourceToInline(raw, plain))) return raw;
  if (plain) return inlineText(normalized);
  // Serializing runs separately keeps the older markup parser unambiguous.
  return legacy.map(n => {
    if (n.type === "hardBreak") return "\n";
    const bold = n.marks?.some(m => m.type === "bold"), highlighted = n.marks?.some(m => m.type === "highlight");
    const text = n.text ?? "";
    if (bold && highlighted && !/[=*\n]/.test(text)) return `==**${text}**==`;
    if (bold && !/[\*\n]/.test(text)) return `**${text}**`;
    if (highlighted && !/[=\n]/.test(text)) return `==${text}==`;
    return text;
  }).join("");
}

export function textNode(type: string, raw = "", style?: ColumnTextStyle, extra: A = {}): JSONContent {
  const plain = ["columnTitle", "sectionHeader", "shortAnswerTitle"].includes(type);
  return { type, attrs: { raw, typography: style ?? null, ...extra }, content: sourceToInline(raw, plain) };
}

function dataNode(type: string, data: unknown, extra: A = {}): JSONContent {
  return { type, attrs: { data: clone(data), ...extra } };
}

function legacyDocument(column: Column): ColumnEditorDoc {
  const nodes: JSONContent[] = [textNode("columnTitle", column.title, column.titleStyle)];
  if (column.shortAnswer) {
    const answer = column.shortAnswer;
    nodes.push({ type: "shortAnswerBox", attrs: { eyebrow: answer.eyebrow, hasNote: answer.note !== undefined }, content: [
      textNode("shortAnswerTitle", answer.title, answer.titleStyle),
      ...answer.body.map((raw, i) => textNode("paragraph", raw, answer.bodyStyles?.[i] ?? undefined)),
      ...(answer.note === undefined ? [] : [textNode("answerNote", answer.note)]),
    ] });
  }
  if (column.keyPoints.length) nodes.push({ type: "summaryBox", content: column.keyPoints.map(raw => textNode("summaryPoint", raw)) });
  for (const section of column.sections) {
    if (section.kind === "image") { nodes.push(dataNode("columnFigure", section, { placement: "standalone" })); continue; }
    const { body, heading, lead, headingStyle, leadStyle, bodyStyles, inlineFigures, figure, table, callout, twoCol, additionalBlocks, ...meta } = section;
    const content: JSONContent[] = [textNode("sectionHeader", heading, headingStyle, { no: section.no, en: section.en ?? "" })];
    if (lead !== undefined) content.push(textNode("lead", lead, leadStyle));
    for (const [i, raw] of body.entries()) {
      const match = inlineColumnImage.exec(raw);
      if (match) {
        const metadata = inlineFigures?.find(f => f.src === match[2]);
        content.push(dataNode("columnFigure", metadata ?? { src: match[2], alt: match[1], caption: match[1] }, { placement: "inline", raw, hadMetadata: !!metadata, originalData: metadata ?? null, typography: bodyStyles?.[i] ?? null }));
      } else if (raw.trim() === COLUMN_DIVIDER) content.push({ type: "columnDivider" });
      else if (raw.startsWith("> ")) content.push(textNode("pullQuote", raw.slice(2), bodyStyles?.[i] ?? undefined));
      else content.push(textNode("paragraph", raw, bodyStyles?.[i] ?? undefined));
    }
    if (figure) content.push(dataNode("columnFigure", figure, { placement: "attached" }));
    if (table) content.push(dataNode("comparisonTable", table));
    if (callout) content.push(dataNode("calloutCard", callout));
    if (twoCol) content.push(dataNode("twoCards", twoCol));
    for (const block of additionalBlocks ?? []) content.push(dataNode(block.type, block.data));
    nodes.push({ type: "columnSection", attrs: { meta: clone(meta), hadInlineFigures: inlineFigures !== undefined, hadBodyStyles: bodyStyles !== undefined }, content });
  }
  nodes.push(...column.faqs.map(faq => dataNode("columnFaq", faq)));
  return { type: "doc", attrs: { keySentences: column.key_sentences ?? null }, content: nodes };
}

function setOptional<T extends object, K extends keyof T>(object: T, key: K, value: T[K] | undefined) {
  if (value === undefined) delete object[key]; else object[key] = value;
}
function styleOf(node: JSONContent) { return cleanTextStyle(attrs(node).typography); }

export function editorDocToColumn(doc: ColumnEditorDoc, base: Column): Column {
  const result = clone(base);
  delete result.editorDoc;
  if (Array.isArray(doc.attrs?.keySentences)) result.key_sentences = clone(doc.attrs.keySentences);
  const sections: Column["sections"] = [], faqs: ColumnFaq[] = [];
  result.keyPoints = [];
  delete result.shortAnswer;
  let current: ColumnArticleSection | undefined;
  let serial = 0;
  const makeSection = () => ({ kind: "section" as const, id: `section-${globalThis.crypto.randomUUID()}`, no: String(++serial).padStart(2, "0"), heading: "", body: [] });
  function readSection(node: JSONContent) {
    const metadata = attrs(node).meta as Partial<ColumnArticleSection> | undefined;
    const fallback = metadata?.id ? undefined : makeSection();
    const section: ColumnArticleSection = { ...(fallback ?? {}), ...metadata, id: metadata?.id ?? fallback!.id, no: metadata?.no ?? fallback?.no ?? "01", heading: "", body: [] };
    const styles: (ColumnTextStyle | null)[] = [];
    const figures: ColumnFigureImage[] = [];
    const readBody = (block: JSONContent, prefix = "") => {
      section.body.push(prefix + inlineToSource(block));
      styles.push(styleOf(block) ?? null);
    };
    for (const block of children(node)) {
      const a = attrs(block);
      switch (block.type) {
        case "sectionHeader": section.heading = inlineToSource(block, true); setOptional(section, "headingStyle", styleOf(block)); setOptional(section, "en", str(a.en) || undefined); break;
        case "lead": if (section.lead === undefined && !section.body.length) { section.lead = inlineToSource(block); setOptional(section, "leadStyle", styleOf(block)); } else readBody(block); break;
        case "paragraph": readBody(block); break;
        case "heading": readBody(block); break;
        case "pullQuote": readBody(block, "> "); break;
        case "blockquote": for (const p of children(block)) readBody(p, "> "); break;
        case "bulletList": case "orderedList": for (const item of children(block)) for (const p of children(item)) readBody(p); break;
        case "columnFigure": {
          const data = clone(a.data) as ColumnFigureImage & { kind?: string };
          if (a.placement === "attached" && !section.figure) { section.figure = { ...data, kind: data.kind === "layers" ? "layers" : "image" } as ColumnArticleSection["figure"]; break; }
          const raw = str(a.raw);
          const match = inlineColumnImage.exec(raw);
          section.body.push(match && match[1] === data.caption && match[2] === data.src ? raw : figureMarker(data));
          styles.push(styleOf(block) ?? null);
          if (a.hadMetadata || !raw || !same(data, { src: match?.[2], alt: match?.[1], caption: match?.[1] })) figures.push(data);
          break;
        }
        case "comparisonTable": if (!section.table) section.table = clone(a.data) as ColumnArticleSection["table"]; else (section.additionalBlocks ??= []).push({ type: "comparisonTable", data: clone(a.data) as NonNullable<ColumnArticleSection["table"]> }); break;
        case "calloutCard": if (!section.callout) section.callout = clone(a.data) as ColumnArticleSection["callout"]; else (section.additionalBlocks ??= []).push({ type: "calloutCard", data: clone(a.data) as NonNullable<ColumnArticleSection["callout"]> }); break;
        case "twoCards": if (!section.twoCol) section.twoCol = clone(a.data) as ColumnArticleSection["twoCol"]; else (section.additionalBlocks ??= []).push({ type: "twoCards", data: clone(a.data) as NonNullable<ColumnArticleSection["twoCol"]> }); break;
        case "columnFaq": faqs.push(clone(a.data) as ColumnFaq); break;
        case "columnDivider": section.body.push(COLUMN_DIVIDER); styles.push(null); break;
      }
    }
    if (figures.length || attrs(node).hadInlineFigures) section.inlineFigures = figures;
    if (styles.some(Boolean) || attrs(node).hadBodyStyles) section.bodyStyles = styles;
    sections.push(section);
    current = section;
  }
  for (const node of children(doc)) {
    const a = attrs(node);
    switch (node.type) {
      case "columnTitle": result.title = inlineToSource(node, true); setOptional(result, "titleStyle", styleOf(node)); break;
      case "shortAnswerBox": {
        const title = children(node).find(n => n.type === "shortAnswerTitle"), note = children(node).find(n => n.type === "answerNote");
        const paras = children(node).filter(n => n.type === "paragraph");
        result.shortAnswer = { eyebrow: str(a.eyebrow), title: title ? inlineToSource(title, true) : "", body: paras.map(n => inlineToSource(n)) };
        if (title && styleOf(title)) result.shortAnswer.titleStyle = styleOf(title);
        const styles = paras.map(p => styleOf(p) ?? null);
        if (styles.some(Boolean) || base.shortAnswer?.bodyStyles) result.shortAnswer.bodyStyles = styles;
        if (note) result.shortAnswer.note = inlineToSource(note);
        break;
      }
      case "summaryBox": result.keyPoints.push(...children(node).map(n => inlineToSource(n))); break;
      case "columnSection": readSection(node); break;
      case "columnFaq": faqs.push(clone(a.data) as ColumnFaq); break;
      case "columnFigure": sections.push({ ...(clone(a.data) as ColumnFigureImage), kind: "image" }); current = undefined; break;
      default: {
        if (!current) { current = makeSection(); sections.push(current); }
        current.body.push(inlineToSource(node));
        if (current.bodyStyles || styleOf(node)) {
          current.bodyStyles = Array.from({ length: current.body.length }, (_, i) => current!.bodyStyles?.[i] ?? null);
          current.bodyStyles[current.body.length - 1] = styleOf(node) ?? null;
        }
      }
    }
  }
  result.sections = sections;
  result.faqs = faqs;
  return result;
}

// The editor document is the article whenever a column has one: the public
// page and the editor both draw it, with every mark the editor added. Saving
// rebuilds the text fields (source) from it (app/admin/columnActions.ts), so
// the two agree. Older columns without one are drawn from their source.
export function columnToEditorDoc(column: Column): ColumnEditorDoc {
  if (column.editorDoc) {
    try { return sanitizeEditorDoc(column.editorDoc); } catch { /* invalid optional document: rebuild from source */ }
  }
  return legacyDocument(column);
}

// The stored document as-is when its text fields still match the column's
// source, undefined otherwise.
export function retainedEditorDoc(column: Column): ColumnEditorDoc | undefined {
  if (column.editorDoc) {
    try {
      const restored = editorDocToColumn(column.editorDoc, column);
      if (same(editorProjection(restored), editorProjection(column))) return clone(column.editorDoc);
    } catch { /* invalid or stale optional document: rebuild from source */ }
  }
}

// Whether a stored editor document no longer matches the column's text
// fields (changed outside the editor). The document is still what is shown
// and edited; the admin screen warns about it instead of dropping either.
export function editorDocMismatch(column: Column): boolean {
  return !!column.editorDoc && !retainedEditorDoc(column);
}

function editorProjection(column: Column) {
  const normalized = normalizeColumnLayout(column);
  return {
    title: column.title.trim(), titleStyle: column.titleStyle, keyPoints: column.keyPoints.filter(point => point.trim()),
    shortAnswer: column.shortAnswer && { ...column.shortAnswer, body: column.shortAnswer.body.filter(line => line.trim()), bodyStyles: column.shortAnswer.bodyStyles?.some(Boolean) ? column.shortAnswer.bodyStyles : undefined },
    sections: normalized.sections.map(section => {
      if (section.kind === "image") return section;
      const { inlineFigures, bodyStyles, ...rest } = section;
      delete rest.clauseBreaks;
      delete (rest as Partial<ColumnArticleSection>).no;
      delete rest.kind;
      return { ...rest, body: rest.body.filter(line => line.trim()), inlineFigures: inlineFigures?.length ? inlineFigures : undefined, bodyStyles: bodyStyles?.some(Boolean) ? bodyStyles : undefined };
    }), faqs: column.faqs.filter(faq => faq.q.trim() || faq.a.trim() || faq.summary?.trim()),
  };
}

// Only the known document schema is accepted from an editing client. Data
// fields are subsequently validated against the column's stored/uploaded assets.
export function sanitizeEditorDoc(input: JSONContent): ColumnEditorDoc {
  const nodes = new Set<string>(EDITOR_NODE_TYPES);
  let count = 0;
  const text = (value: unknown, max = 20000) => {
    if (typeof value !== "string" || value.includes("\0") || value.length > max) throw new Error("invalid editor field");
    return value;
  };
  const optional = (value: unknown, max = 20000) => value == null ? undefined : text(value, max);
  const card = (value: unknown) => {
    const item = value as { eyebrow: unknown; title: unknown; body: unknown };
    return { eyebrow: text(item.eyebrow, 300), title: text(item.title, 400), body: text(item.body) };
  };
  function cleanData(type: string, data: unknown) {
    const value = data as Record<string, unknown>;
    if (type === "columnFaq") return { q: text(value.q, 1000), a: text(value.a), ...(value.summary !== undefined ? { summary: optional(value.summary) } : {}), ...(value.answeredAt !== undefined ? { answeredAt: optional(value.answeredAt, 10) } : {}), ...(value.needsReview !== undefined ? { needsReview: value.needsReview === true } : {}), ...(value.summaryNeedsReview !== undefined ? { summaryNeedsReview: value.summaryNeedsReview === true } : {}) };
    if (type === "comparisonTable") {
      if (!Array.isArray(value.head) || value.head.length < 1 || value.head.length > 20 || !Array.isArray(value.rows) || value.rows.length > 120) throw new Error("invalid table");
      return { caption: optional(value.caption, 1000), head: value.head.map(cell => text(cell, 1000)), rows: value.rows.map(row => { if (!Array.isArray(row) || row.length > 20) throw new Error("invalid row"); return row.map(cell => text(cell, 2000)); }) };
    }
    if (type === "twoCards") {
      if (!Array.isArray(value.items) || value.items.length !== 2) throw new Error("invalid cards");
      return { items: value.items.map(card) };
    }
    if (type === "calloutCard") return card(value);
    // Preserve existing figure metadata, with its original type and dimensions.
    if (value.kind === "layers") return { kind: "layers", caption: text(value.caption, 1000), ...(value.needsReview === true ? { needsReview: true } : {}) };
    const figure = value as unknown as ColumnFigureImage & { kind?: string; ratio?: string };
    text(figure.src, 1500); text(figure.alt, 500); text(figure.caption, 1000); optional(figure.source, 1000);
    if (figure.size !== undefined && !["small", "body", "wide"].includes(figure.size)) throw new Error("invalid figure size");
    if (figure.ratio !== undefined && !["16/9", "4/5", "original"].includes(figure.ratio)) throw new Error("invalid figure ratio");
    for (const n of [figure.width, figure.height]) if (n !== undefined && (!Number.isInteger(n) || n < 1 || n > 12000)) throw new Error("invalid figure dimension");
    if (figure.pins && (!Array.isArray(figure.pins) || figure.pins.length > 20 || figure.pins.some(pin => ![pin.x, pin.y].every(n => Number.isFinite(n) && n >= 0 && n <= 100) || typeof pin.label !== "string" || pin.label.length > 300))) throw new Error("invalid figure pins");
    const { src, alt, caption, size, source, width, height, pins, aiGenerated, kind, ratio } = figure;
    return Object.fromEntries(Object.entries({ src, alt, caption, size, source, width, height, pins, aiGenerated: aiGenerated === true || undefined, kind: kind === "image" ? kind : undefined, ratio, ...checkedCropDetails(figure) }).filter(([, field]) => field !== undefined));
  }
  const visit = (node: JSONContent, depth: number): JSONContent => {
    if (!node || !nodes.has(node.type ?? "") || depth > 12 || ++count > 15000) throw new Error("invalid editor document");
    if (node.type === "text") {
      if (typeof node.text !== "string" || !node.text || node.text.includes("\0")) throw new Error("invalid editor text");
      return { type: "text", text: node.text, marks: markList(node.marks) };
    }
    const a = attrs(node);
    const safe: A = {};
    for (const key of ["raw", "en", "no", "eyebrow", "placement"] as const) if (typeof a[key] === "string") safe[key] = a[key];
    for (const key of ["hadMetadata", "hadInlineFigures", "hadBodyStyles", "hasNote"] as const) if (typeof a[key] === "boolean") safe[key] = a[key];
    // Line breaks set by hand (lib/columnTextLayout.ts).
    if (a.manualBreaks === true && ["columnTitle", "shortAnswerTitle", "paragraph"].includes(node.type!)) safe.manualBreaks = true;
    if (a.typography) safe.typography = cleanTextStyle(a.typography);
    if (node.type === "doc" && Array.isArray(a.keySentences)) safe.keySentences = a.keySentences.slice(0, 3).map(value => text(value, 4000));
    if (a.meta && node.type === "columnSection") {
      const { id, no, en, kind } = a.meta as ColumnArticleSection;
      safe.meta = { id, no, ...(en !== undefined ? { en } : {}), kind };
    }
    if (a.data !== undefined && ["columnFigure", "comparisonTable", "calloutCard", "twoCards", "columnFaq"].includes(node.type!)) {
      if (!a.data || typeof a.data !== "object" || Array.isArray(a.data)) throw new Error("invalid editor block");
      safe.data = cleanData(node.type!, a.data);
    }
    if (a.originalData === null) safe.originalData = null;
    const content = node.content?.map(child => visit(child, depth + 1)) ?? [];
    const allowed: Record<string, string[]> = {
      doc: ["columnTitle", "shortAnswerBox", "summaryBox", "columnSection", "columnFigure", "columnFaq"],
      columnSection: ["sectionHeader", "paragraph", "heading", "lead", "pullQuote", "columnFigure", "comparisonTable", "calloutCard", "twoCards", "blockquote", "bulletList", "orderedList", "columnDivider"],
      shortAnswerBox: ["shortAnswerTitle", "paragraph", "answerNote"], summaryBox: ["summaryPoint"],
      bulletList: ["listItem"], orderedList: ["listItem"], listItem: ["paragraph", "bulletList", "orderedList"], blockquote: ["paragraph", "heading", "lead", "pullQuote"],
    };
    const accepted = allowed[node.type!] ?? (["columnFigure", "comparisonTable", "calloutCard", "twoCards", "columnFaq", "columnDivider", "hardBreak"].includes(node.type!) ? [] : ["text", "hardBreak"]);
    if (content.some(child => !accepted.includes(child.type!))) throw new Error("invalid editor block placement");
    return { type: node.type, ...(Object.keys(safe).length ? { attrs: safe } : {}), ...(node.content ? { content } : {}) };
  };
  if (input.type !== "doc" || !Array.isArray(input.content)) throw new Error("invalid editor document");
  return visit(input, 0);
}

// Each block keeps the source text it was loaded from (attrs.raw) so that
// unedited text is saved byte for byte. Once the block was edited that copy is
// out of date, and a note already written out ([원장 확인: …]) would live on in it
// and keep the published page closed (containsPlaceholder reads the whole
// document). Bring the copies in line with the text.
export function refreshSourceText(node: JSONContent): JSONContent {
  const a = attrs(node);
  if (typeof a.raw === "string" && a.raw) {
    if (node.type === "columnFigure") {
      const match = inlineColumnImage.exec(a.raw), data = a.data as ColumnFigureImage;
      if (match?.[1] !== data?.caption || match?.[2] !== data?.src) return { ...node, attrs: { ...a, raw: "" } };
    } else {
      const raw = inlineToSource(node, ["columnTitle", "sectionHeader", "shortAnswerTitle"].includes(node.type!));
      if (raw !== a.raw) return { ...node, attrs: { ...a, raw } };
    }
  }
  return node.content ? { ...node, content: node.content.map(refreshSourceText) } : node;
}

export function reconcileEditorDoc(document: ColumnEditorDoc, column: Column): ColumnEditorDoc {
  // The persisted sidecar uses the validated fields of the accepted document.
  // Its canonical source projection is retained when database normalization
  // adds derived metadata such as figure dimensions and section numbers.
  const sections = new Map(column.sections.flatMap(section => section.kind === "image" ? [] : [[section.id, section]]));
  const next = clone(refreshSourceText(document));
  next.attrs = { ...next.attrs, keySentences: column.key_sentences ?? [] };
  for (const node of children(next)) {
    if (node.type !== "columnSection") continue;
    const section = sections.get((attrs(node).meta as ColumnArticleSection)?.id);
    if (!section) continue;
    node.attrs = { ...node.attrs, meta: { ...node.attrs?.meta, id: section.id, no: section.no, kind: section.kind } };
    const header = children(node).find(child => child.type === "sectionHeader");
    if (header) header.attrs = { ...header.attrs, no: section.no };
  }
  return next;
}

const transition = /^(?:그런데|하지만|그래서|따라서|예를 들면|물론|결국|사실|여기서)(?:[\s,]|$)/;
export function paragraphBreakSuggestions(text: string): number[] {
  const starts: number[] = [];
  for (const match of text.matchAll(/[.!?。！？](?:["”’')\]]*)\s+/g)) {
    const start = match.index! + match[0].length;
    if (start < text.length) starts.push(start);
  }
  const suggestions = starts.filter(start => transition.test(text.slice(start)));
  if (starts.length >= 5) suggestions.push(starts[3]);
  return [...new Set(suggestions)].sort((a, b) => a - b);
}
