import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const { parse } = require("next/dist/compiled/node-html-parser");
const react = JSON.stringify(pathToFileURL(require.resolve("react")).href);
// Only the framework-specific host primitives are adapted for offline SSR.
// The column, FAQ, figures, rich text and other reading components are real.
const adapters = {
  "next/image": `import React from ${react}; export default function Image({fill, preload, priority, unoptimized, ...props}) { return React.createElement('img', props); }`,
  "next/link": `import React from ${react}; export default function Link({prefetch, replace, scroll, children, ...props}) { return React.createElement('a', props, children); }`,
  "next/script": "export default function Script() { return null; }",
  "next/navigation": "export function notFound() { throw new Error('not found'); } export function usePathname() { return '/column/sample'; }",
  "@/app/fonts": "export const columnMyeongjo = {variable: 'qa-column-myeongjo'};",
  "@/components/DevEditorMount": "export function DevEditorMount() { return null; }",
};

registerHooks({
  resolve(specifier, context, next) {
    if (adapters[specifier]) return { url: `data:text/javascript,${encodeURIComponent(adapters[specifier])}`, shortCircuit: true };
    const parent = context.parentURL?.startsWith("file:") ? fileURLToPath(context.parentURL) : "";
    const local = specifier.startsWith("@/") ? path.join(root, specifier.slice(2))
      : specifier.startsWith(".") && parent.startsWith(root) && !parent.includes("/node_modules/") ? path.resolve(path.dirname(parent), specifier) : null;
    if (local) {
      const file = [local, `${local}.ts`, `${local}.tsx`, `${local}.js`, path.join(local, "index.ts")].find((candidate) => existsSync(candidate) && /\.(?:[jt]sx?|css)$/.test(candidate));
      if (file) return { url: pathToFileURL(file).href, shortCircuit: true };
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith("file:")) {
      const file = fileURLToPath(url);
      if (file.startsWith(root) && !file.includes("/node_modules/")) {
        if (file.endsWith(".css")) {
          const prefix = path.basename(file, ".module.css");
          return { format: "module", source: `export default new Proxy({}, { get: (_, key) => ${JSON.stringify(`${prefix}_`)} + String(key) });`, shortCircuit: true };
        }
        if (file.endsWith(".tsx")) return {
          format: "module",
          source: ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }, fileName: file }).outputText,
          shortCircuit: true,
        };
      }
    }
    return next(url, context);
  },
});

const { ColumnArticle } = await import("../app/column/[slug]/ColumnArticle.tsx");
const { columns } = await import("../content/columns.ts");
const { getCategory } = await import("../content/treatments.ts");
const { getRelatedColumns } = await import("../lib/column-display.ts");
const { stripMotionMarkup } = await import("../lib/motion.ts");
const { articleGraph } = await import("../lib/seo.ts");
const { normalizeColumnLayout, resolveInlineFigure, columnQuoteText } = await import("../lib/columnWebzine.ts");
const content = JSON.parse(readFileSync(path.join(root, "content/site-content.json"), "utf8"));
const slugs = ["xerf-vs-thermage", "ulthera-prime-shots", "ulthera-low-volume-face", "thermage-vs-ulthera", "lifting-cold-compress"];
const text = (value) => stripMotionMarkup(value ?? "").replace(/\s+/g, " ").trim();
const elements = (node) => node.childNodes.filter((child) => child.nodeType === 1);

// Line breaks read as the line breaks they are (the page draws "\n" as <br>).
const render = (column, published) => parse(renderToStaticMarkup(createElement(ColumnArticle, { column, content, relatedColumns: getRelatedColumns(column, published) })).replace(/<br[^>]*>/g, "\n"));

function assertRenderedArticle(column, published) {
  const dom = render(column, published);
  const body = dom.querySelector("[data-article-body]");
  const headers = dom.querySelectorAll("h1");
  assert.equal(headers.length, 1);
  assert.equal(headers[0].textContent, column.title);
  assert.ok(dom.querySelector("[data-detail-hero]").querySelector("[data-webzine-cover] img"));
  assert.ok(dom.querySelector("[data-detail-hero] h1"));
  assert.ok(dom.querySelector("[data-column-block='toc']"));
  assert.equal(dom.querySelectorAll("[data-column-block='toc'] details[open]").length, 0);
  const navButton = dom.querySelector("[data-column-block='toc'] button[aria-controls='column-question-dialog']");
  assert.equal(navButton.textContent, content["home.latest.ctaButton"].value);
  assert.equal(navButton.getAttribute("aria-haspopup"), "dialog");
  const questionDialog = dom.querySelector("#column-question-dialog");
  assert.ok(questionDialog && !questionDialog.hasAttribute("open"));
  assert.ok(questionDialog.querySelector(`textarea[id='qna-question-${column.slug}-modal']`));
  assert.equal(questionDialog.querySelectorAll("h2").length, 0);
  // The floating quick-action bar (call/kakao/directions/promotion/...) only
  // shows on home/treatment pages, not on column pages - see ColumnArticle.tsx.
  assert.equal(dom.querySelectorAll("[data-column-quick-menu]").length, 0);
  assert.equal(dom.querySelectorAll("[data-mobile-bottom-bar]").length, 0);

  const actualSections = body.querySelectorAll("[data-detail-reveal='section']");
  const sourceSections = column.sections.filter((section) => section.kind !== "image");
  for (const [index, section] of sourceSections.entries()) {
    const rendered = actualSections[index];
    assert.equal(rendered.id, section.id);
    assert.equal(rendered.querySelector("[data-section-number]").textContent, String(index + 1).padStart(2, "0"));
    assert.equal(rendered.querySelector("h2").textContent, section.heading);
    const sourceText = [section.lead, ...section.body.filter((value) => !resolveInlineFigure(section, value)).map(columnQuoteText)].filter((value) => value && !value.includes("[원장 확인]")).map(text).filter(Boolean);
    const actualText = elements(rendered).filter((entry) => ["P", "BLOCKQUOTE"].includes(entry.tagName)).map((entry) => text(entry.textContent)).filter(Boolean);
    assert.deepEqual(actualText, sourceText, `${column.slug}/${section.id}: rendered paragraphs and quotations`);
    if (section.table) {
      const originalRows = [section.table.head, ...section.table.rows].map((row) => row.map((cell) => cell.trim() ? cell : "—"));
      const renderedRows = rendered.querySelectorAll("table tr").map((row) => elements(row).map((cell) => cell.textContent));
      assert.deepEqual(renderedRows, originalRows, `${column.slug}/${section.id}: table cell contents`);
    }
    // Only one sentence of a section gets the marker (span.key); other
    // highlighted (형광펜) text reads bold (mark.key).
    const marked = new Set(rendered.querySelectorAll("span.key").map((node) => node.closest("p, blockquote, li")));
    assert.ok(marked.size <= 1, `${section.id}: at most one highlighted sentence`);
    assert.equal(rendered.querySelectorAll("p[data-detail-reveal], figure[data-detail-reveal], table[data-detail-reveal]").length, 0);
  }
  const shortAnswer = body.querySelector("#ans");
  if (column.shortAnswer?.body?.length) {
    assert.ok(shortAnswer);
    assert.deepEqual(elements(shortAnswer).filter((node) => node.tagName === "P").map((node) => text(node.textContent)), column.shortAnswer.body.filter((value) => value.trim()).map(text));
  }
  const summary = body.querySelector("#summary");
  if (summary) {
    // One item per point; from the fourth on they continue the third (CSS).
    const sourcePoints = column.keyPoints.filter((value) => value.trim()).map(text);
    const renderedPoints = elements(summary).map((node) => text(node.textContent));
    assert.deepEqual(renderedPoints, sourcePoints);
  }
  body.querySelectorAll("figure").forEach((figure, index) => assert.ok(figure.querySelector("figcaption")?.textContent.startsWith(`그림 ${index + 1}.`), `figure ${index + 1} numbering`));

  const faq = dom.querySelector("#qa");
  const author = dom.querySelector("[data-column-block='author']");
  assert.ok(author);
  if (faq) {
    const seen = new Set();
    const sourceFaqs = column.faqs.filter((item) => {
      const normalized = item.q.replace(/\s+/g, "").replace(/[?？]/g, "");
      if (item.needsReview || !item.a.trim() || item.a.includes("[원장 확인]") || seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
    assert.deepEqual(faq.querySelectorAll("[data-faq-item] button > span:nth-child(2)").map((node) => node.textContent), sourceFaqs.map((item) => item.q));
    assert.deepEqual(faq.querySelectorAll("[data-faq-item] p").map((node) => text(node.textContent)), sourceFaqs.map((item) => text(item.a)));
    assert.ok(dom.toString().indexOf('id="qa"') < dom.toString().indexOf('data-column-block="author"'));
  }
  assert.ok(dom.toString().indexOf('data-column-block="author"') < dom.toString().indexOf('data-column-block="related"'));
  assert.deepEqual(JSON.parse(dom.querySelector('script[type="application/ld+json"]').innerHTML), articleGraph(content, column, getCategory(column.categorySlug).name));
}

for (const slug of slugs) test(`${slug}: actual column markup and medical text`, () => {
  assertRenderedArticle(columns.find((column) => column.slug === slug), columns);
});

test("Saved typography appears in the reader without changing the visible text or JSON-LD", () => {
  const column = structuredClone(columns[0]);
  const section = column.sections.find(s => s.kind !== "image" && s.body.length >= 1);
  section.bodyStyles = [{ font: "serif", size: 20, fitLine: true, align: "center" }];
  section.headingStyle = { size: 32, align: "left" };
  const rendered = render(column, columns);
  // The block's own style, as in the editor.
  const fit = rendered.querySelectorAll("[data-article-body] p").find((node) => /text-align:center/.test(node.getAttribute("style") ?? ""));
  assert.ok(fit);
  assert.match(fit.getAttribute("style"), /text-align:center/);
  assert.match(fit.getAttribute("style"), /20px/);
  assertRenderedArticle(column, columns);
});

const beforeDir = process.env.COLUMN_LAYOUT_BEFORE_DIR;
test("actual markup using captured published rows", { skip: !beforeDir }, () => {
  const published = JSON.parse(readFileSync(path.join(beforeDir, "published.json"), "utf8")).map((row) => normalizeColumnLayout({ ...row.data, publishedAt: row.published_at ?? row.data.publishedAt, updatedAt: row.data.updatedAt ?? (!row.data.publishedAt ? row.updated_at.slice(0, 10) : undefined) }));
  for (const column of published) assertRenderedArticle(column, published);
});

const { columnToEditorDoc, editorDocToColumn, sanitizeEditorDoc } = await import('../lib/columnEditorDoc.ts');
const { getSchema } = await import('@tiptap/core');
const { columnExtensions } = await import('../app/admin/columnEditorExtensions.tsx');
const editorSchema = getSchema(columnExtensions());
for (const slug of slugs) test(`${slug}: ProseMirror round trip keeps text and figures`, () => {
  const original = normalizeColumnLayout(columns.find(column => column.slug === slug));
  const doc = editorSchema.nodeFromJSON(columnToEditorDoc(original));
  doc.check();
  const restored = editorDocToColumn(sanitizeEditorDoc(doc.toJSON()), original);
  assert.equal(restored.title, original.title);
  assert.deepEqual(restored.shortAnswer, original.shortAnswer);
  assert.deepEqual(restored.keyPoints, original.keyPoints);
  assert.deepEqual(restored.faqs, original.faqs);
  assert.deepEqual(restored.sections, original.sections);
});

test('ProseMirror undo restores formatting, splits, moves and deleted blocks', async () => {
  const { EditorState, TextSelection } = await import('@tiptap/pm/state');
  const { history, undo, redo } = await import('@tiptap/pm/history');
  const { moveEditorBlock, splitSelectedParagraph } = await import('../app/admin/columnEditorExtensions.tsx');
  const original = normalizeColumnLayout(columns.find(c => c.slug === slugs[0]));
  const doc = editorSchema.nodeFromJSON(columnToEditorDoc(original));
  let state = EditorState.create({ doc, plugins: [history()] });
  const dispatch = tr => { state = state.apply(tr); };
  const facade = { get state() { return state; }, view: { dispatch } };
  const paragraphs = [];
  state.doc.descendants((node, pos) => { if (node.type.name === 'paragraph' && node.textContent.length > 15) paragraphs.push({ node, pos }); });
  const { pos } = paragraphs[0];
  dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos + 1, pos + 8)));
  dispatch(state.tr.addMark(pos + 1, pos + 8, editorSchema.marks.italic.create()));
  assert.ok(undo(state, dispatch));
  assert.deepEqual(state.doc.toJSON(), doc.toJSON());
  assert.ok(redo(state, dispatch));
  const formatted = state.doc.toJSON();
  assert.ok(splitSelectedParagraph(facade));
  assert.ok(undo(state, dispatch));
  assert.deepEqual(state.doc.toJSON(), formatted);
  let movable;
  state.doc.descendants((node, p) => { if (!movable && node.type.name === 'paragraph') { const $p = state.doc.resolve(p); const next = $p.parent.maybeChild($p.index() + 1); if (next?.type.name === 'paragraph') movable = { node, pos: p }; } });
  assert.ok(movable);
  assert.ok(moveEditorBlock(facade, movable.pos, 1));
  assert.ok(undo(state, dispatch));
  assert.deepEqual(state.doc.toJSON(), formatted);
  let figure;
  state.doc.descendants((node, pos) => { if (!figure && node.type.name === 'columnFigure') figure = { node, pos }; });
  assert.ok(figure);
  dispatch(state.tr.delete(figure.pos, figure.pos + figure.node.nodeSize));
  assert.ok(undo(state, dispatch));
  assert.deepEqual(state.doc.toJSON(), formatted);
  const restored = editorDocToColumn(state.doc.toJSON(), original);
  restored.editorDoc = sanitizeEditorDoc(state.doc.toJSON());
  const reopened = columnToEditorDoc(JSON.parse(JSON.stringify(restored)));
  assert.ok(JSON.stringify(reopened).includes('"italic"'));
});

test('Rich marks and additional comparison blocks survive saved column JSON and render publicly', () => {
  const original = normalizeColumnLayout(columns.find(c => c.slug === slugs[0]));
  const doc = columnToEditorDoc(original);
  const section = doc.content.find(n => n.type === 'columnSection' && n.content.some(p => p.type === 'paragraph' && p.content?.length));
  const para = section.content.find(n => n.type === 'paragraph' && n.content?.length);
  const run = para.content.find(n => n.type === 'text');
  run.marks = [...(run.marks ?? []), { type: 'italic' }, { type: 'underline' }, { type: 'accent' }];
  section.content.push({ type: 'comparisonTable', attrs: { data: { head: ['A', 'B'], rows: [['테스트 A', '테스트 B']] } } });
  section.content.push({ type: 'comparisonTable', attrs: { data: { head: ['C', 'D'], rows: [['테스트 C', '테스트 D']] } } });
  const schemaDoc = editorSchema.nodeFromJSON(doc); schemaDoc.check();
  const sanitized = sanitizeEditorDoc(schemaDoc.toJSON());
  const projected = editorDocToColumn(sanitized, original);
  projected.editorDoc = sanitized;
  const saved = normalizeColumnLayout(JSON.parse(JSON.stringify(projected)));
  assert.ok(JSON.stringify(columnToEditorDoc(saved)).includes('"italic"'));
  const view = parse(renderToStaticMarkup(createElement(ColumnArticle, { column: saved, content, relatedColumns: [] })));
  const rendered = view.querySelector(`[id="${section.attrs.meta.id}"]`);
  assert.ok(rendered.querySelector('em u') || rendered.querySelector('u em'));
  assert.match(rendered.textContent, /테스트 A/);
  assert.match(rendered.textContent, /테스트 C/);
});
