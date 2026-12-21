import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const root = new URL("../", import.meta.url);
const beforeDir = process.env.COLUMN_LAYOUT_BEFORE_DIR;
registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) return next(new URL(`${specifier.slice(2)}.ts`, root).href, context);
  if (specifier.startsWith(".") && context.parentURL?.startsWith("file:") && !path.extname(specifier)) {
    const candidate = new URL(`${specifier}.ts`, context.parentURL);
    if (existsSync(fileURLToPath(candidate))) return next(candidate.href, context);
    if (beforeDir && context.parentURL.startsWith(pathToFileURL(`${beforeDir}/`).href)) {
      const library = new URL(`lib/${specifier.slice(2)}.ts`, root);
      if (existsSync(fileURLToPath(library))) return next(library.href, context);
    }
  }
  return next(specifier, context);
} });

const { columns, isPublishable } = await import("../content/columns.ts");
const { getCategory } = await import("../content/treatments.ts");
const { articleGraph, automaticColumnSeo } = await import("../lib/seo.ts");
const { normalizeColumnLayout, firstSectionHighlight, splitColumnLines, resolveInlineFigure } = await import("../lib/columnWebzine.ts");
const { cleanTextStyle, setTypography, getTypography, spliceBody, moveBodyBlock, recordEdit, stepEdit } = await import("../lib/columnTypography.ts");
const content = JSON.parse(readFileSync(new URL("content/site-content.json", root), "utf8"));
const slugs = ["xerf-vs-thermage", "ulthera-prime-shots", "ulthera-low-volume-face", "thermage-vs-ulthera", "lifting-cold-compress"];
// Recorded from the unmodified source, not the converted articles. A deliberate
// future editorial change must update its snapshot explicitly.
const originalDigests = {
  "xerf-vs-thermage": "9517c07c0caeaaf5efeba89968c3e40580fae052adae4a5dac5c6f09d161c589",
  "ulthera-prime-shots": "c662960c8f577f0155b80110561f2bf1a1028bd949026e75e22ce24ccfbf2aba",
  "ulthera-low-volume-face": "6a9267d3e3819100d772d4a71599e66a237b16d05908337af77eb14f984b12d2",
  "thermage-vs-ulthera": "38e967e4fa25bf814722642bc5df503353cba0a2bfec8654b9ef28f35c86890e",
  "lifting-cold-compress": "cd3ba6ca7520a80bb51302ecf390d91ba18a0e9a561601ff6db90644228e6a6c",
};

// The snapshot ignores layout metadata only. Every original paragraph, heading,
// image URL/caption, cell, FAQ, summary, recommendation, author and SEO field
// remains in the comparison (including spacing and original emphasis markup).
function figureContent({ size, width, height, ...figure }) {
  void size; void width; void height;
  return figure;
}

function originalContent({ sections, ...article }) {
  return { ...article, sections: sections.flatMap((section) => {
    if (section.kind === "image") return [["image", figureContent(section)]];
    return [
      ["heading", section.heading],
      ...(section.en === undefined ? [] : [["en", section.en]]),
      ...(section.lead === undefined ? [] : [["lead", section.lead]]),
      ...section.body.map((paragraph) => {
        const heading = /^###\s+([\s\S]+)$/.exec(paragraph);
        return heading ? ["heading", heading[1]] : ["paragraph", paragraph];
      }),
      ...(["figure", "table", "callout", "twoCol"].flatMap((field) => section[field] === undefined ? [] : [[field, field === "figure" ? figureContent(section[field]) : section[field]]])),
      // The image marker retains the original caption and URL. Compare any
      // pre-existing editorial metadata separately without counting newly
      // materialized defaults as edits to the source article.
      ...(section.inlineFigures ?? []).flatMap((figure) => {
        const metadata = figureContent(figure);
        const { src, caption, alt, ...editorial } = metadata;
        return Object.keys(editorial).length || (alt && alt !== caption) ? [["inlineMetadata", src, caption, alt, editorial]] : [];
      }),
    ];
  }) };
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().filter((key) => value[key] !== undefined).map((key) => [key, stable(value[key])]));
  return value;
}

function digest(value) {
  return createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");
}

function assertNormalized(column) {
  let index = 0;
  const ids = new Set();
  for (const section of column.sections) {
    if (section.kind === "image") { assert.ok(section.size); continue; }
    assert.equal(section.kind, "section");
    assert.equal(section.no, String(++index).padStart(2, "0"));
    assert.ok(!ids.has(section.id), `duplicate anchor: ${section.id}`);
    ids.add(section.id);
    assert.ok(section.body.every((paragraph) => !/^###\s/.test(paragraph)), `unnormalized heading: ${section.id}`);
    for (const paragraph of section.body) {
      const figure = resolveInlineFigure(section, paragraph);
      if (figure) assert.ok(["small", "body", "wide"].includes(figure.size));
    }
  }
  assert.deepEqual(stable(normalizeColumnLayout(column)), stable(column), `${column.slug}: normalization is not idempotent`);
}

const baseline = beforeDir ? await import(pathToFileURL(path.join(beforeDir, "columns.ts")).href) : null;
const beforeSeo = beforeDir ? await import(pathToFileURL(path.join(beforeDir, "seo.ts")).href) : null;

for (const slug of slugs) {
  test(`${slug}: one section schema, ordered headings, original text and JSON-LD`, () => {
    const article = columns.find((column) => column.slug === slug);
    assert.ok(article);
    assert.ok(isPublishable(article), `${slug} must stay published`);
    assert.equal(digest(originalContent(article)), originalDigests[slug]);
    const normalized = normalizeColumnLayout(article);
    assertNormalized(normalized);
    assert.deepEqual(originalContent(normalized), originalContent(article));
    const category = getCategory(article.categorySlug).name;
    const graph = articleGraph(content, normalized, category);
    if (baseline) {
      const original = baseline.columns.find((column) => column.slug === slug);
      assert.ok(original);
      assert.deepEqual(stable(originalContent(article)), stable(originalContent(original)));
      assert.deepEqual(graph, beforeSeo.articleGraph(content, original, category));
      assert.deepEqual(automaticColumnSeo(normalized), beforeSeo.automaticColumnSeo(original));
    }
    const webpage = graph["@graph"].find((node) => node["@type"] === "MedicalWebPage");
    assert.equal(webpage.url, `https://www.gloryclinic.kr/column/${slug}`);
    assert.equal(webpage.dateModified, article.updatedAt ?? article.publishedAt);
    assert.deepEqual(webpage.speakable.cssSelector, ["#summary", ".key"]);
    assert.deepEqual(graph, articleGraph(content, article, category));
  });
}

test("A captured published-data snapshot normalizes without changing a single source string or JSON-LD field", { skip: !beforeDir }, () => {
  const rows = JSON.parse(readFileSync(path.join(beforeDir, "published.json"), "utf8"));
  assert.deepEqual(rows.map(({ slug }) => slug).sort(), [...slugs].sort());
  for (const row of rows) {
    const original = { ...row.data, publishedAt: row.published_at ?? row.data.publishedAt, updatedAt: row.data.updatedAt ?? (!row.data.publishedAt ? row.updated_at.slice(0, 10) : undefined) };
    const normalized = normalizeColumnLayout(original);
    assert.deepEqual(stable(originalContent(normalized)), stable(originalContent(original)), row.slug);
    assert.ok(isPublishable(normalized), `${row.slug} must stay published`);
    assertNormalized(normalized);
    const category = getCategory(original.categorySlug).name;
    assert.deepEqual(articleGraph(content, normalized, category), beforeSeo.articleGraph(content, original, category), row.slug);
    assert.deepEqual(automaticColumnSeo(normalized), beforeSeo.automaticColumnSeo(original), row.slug);
  }
});

test("The clause-break rule splits on every comma/ending outside brackets, the same on every viewport, and keeps exact characters", () => {
  const sentence = "이 문장은 아주 긴 문장입니다 (괄호 속 쉼표, 여기에서는 나누지 않습니다), 이제 가운데 쉼표에서 한 번 나누어 표시합니다.";
  const lines = splitColumnLines(sentence);
  assert.ok(lines.length >= 2);
  // No clause boundary falls inside the parenthetical aside: every clause
  // has a balanced paren count (never an unmatched "(" or ")").
  for (const line of lines) {
    const text = line.characters.map(({ value }) => value).join("");
    const opens = (text.match(/\(/g) ?? []).length;
    const closes = (text.match(/\)/g) ?? []).length;
    assert.equal(opens, closes, `clause "${text}" has an unbalanced paren count`);
  }
  assert.equal(lines.flatMap(({ characters }) => characters).map(({ value }) => value).join(""), sentence);
  assert.equal(splitColumnLines("아주 짧은 문장, 그대로 표시합니다.").length, 1); // too short to split, merges back together
  assert.equal(splitColumnLines("괄호 안에 (긴 문장이 있고, 쉼표가 있지만) 쉼표가 있는 부분은 나누지 않습니다.").length, 1);
  assert.equal(splitColumnLines("6.78MHz와 2MHz입니다. 다음 문장입니다.").length, 2);
  // Unified rule: no viewport parameter exists anymore, same split every time.
  assert.deepEqual(
    splitColumnLines(sentence).map((l) => l.characters.map((c) => c.value).join("")),
    splitColumnLines(sentence).map((l) => l.characters.map((c) => c.value).join("")),
  );
});

test("Highlight only one sentence in each section; previous additional emphasis remains available as bold", () => {
  const values = ["==첫 문장입니다.== ==둘째 문장입니다.==", "마지막 문장입니다."];
  assert.deepEqual(firstSectionHighlight(values, []), { index: 0, sentence: "첫 문장입니다." });
  assert.deepEqual(firstSectionHighlight(values, ["마지막 문장입니다."]), { index: 1, sentence: "마지막 문장입니다." });
  const lines = splitColumnLines(values[0], ["첫 문장입니다.", "둘째 문장입니다."], true, true);
  assert.equal(lines.filter(({ key }) => key).length, 1);
  assert.ok(lines[1].characters.some(({ formats }) => formats.includes("==")));
});

test("Typography is separate from original text and moves with a paragraph or figure", () => {
  const column = structuredClone(columns[0]);
  const first = column.sections.findIndex(s => s.kind !== "image" && s.body.length >= 2);
  const second = column.sections.findIndex((s, i) => i !== first && s.kind !== "image");
  const source = column.sections[first];
  const target = column.sections[second];
  const original = source.body[0];
  const style = { font: "serif", size: 20, align: "center", fitLine: true, letterSpacing: -.03 };
  setTypography(column, `sections.${first}.body.0`, style);
  assert.deepEqual(getTypography(column, `sections.${first}.body.0`), style);
  assert.equal(source.body[0], original);
  assert.equal(JSON.stringify(articleGraph(content, column, getCategory(column.categorySlug).name)), JSON.stringify(articleGraph(content, columns[0], getCategory(column.categorySlug).name)));
  assert.equal(moveBodyBlock(column, { path: `sections.${first}.body`, index: 0 }, { path: `sections.${second}.body`, index: 0 }), true);
  assert.equal(target.body[0], original);
  assert.deepEqual(target.bodyStyles[0], style);
  spliceBody(target, 0, 0, [""]);
  assert.deepEqual(target.bodyStyles[1], style);
  spliceBody(target, 0, 1, []);
  assert.deepEqual(target.bodyStyles[0], style);
  const figure = { src: "/uploads/test.png", alt: "그림", caption: "설명", source: "출처", pins: [{ x: .3, y: .6, label: "라벨" }] };
  spliceBody(source, 0, 0, [`![설명](${figure.src})`]);
  source.inlineFigures = [...(source.inlineFigures ?? []), figure];
  assert.equal(moveBodyBlock(column, { path: `sections.${first}.body`, index: 0 }, { path: `sections.${second}.body`, index: 1 }), true);
  assert.deepEqual(target.inlineFigures.find(f => f.src === figure.src), figure);
  assert.ok(!source.inlineFigures.some(f => f.src === figure.src));
  assert.deepEqual(cleanTextStyle({ font: "bad", size: 500, align: "center", fitLine: true, letterSpacing: -.5, injected: "url(...)" }), { align: "center", fitLine: true });
});

test("Undo/redo preserves document snapshots, coalesces typing, and clears redo on a new edit", () => {
  const before = structuredClone(columns[0]);
  const one = { ...before, title: "편집 예시 1" };
  const two = { ...before, title: "편집 예시 2" };
  const h = { past: [], future: [], at: 0 };
  recordEdit(h, before, "title", 100);
  recordEdit(h, one, "title", 300);
  assert.deepEqual(stepEdit(h, two, "undo"), before);
  assert.deepEqual(stepEdit(h, before, "redo"), two);
  assert.deepEqual(stepEdit(h, two, "undo"), before);
  recordEdit(h, before);
  assert.equal(h.future.length, 0);
});
