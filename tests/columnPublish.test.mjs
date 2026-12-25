import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = new URL("../", import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) return next(new URL(/\.\w+$/.test(specifier) ? specifier.slice(2) : `${specifier.slice(2)}.ts`, root).href, specifier.endsWith(".json") ? { ...context, importAttributes: { type: "json" } } : context);
  if (specifier.startsWith(".") && context.parentURL?.startsWith("file:") && !path.extname(specifier)) {
    const candidate = new URL(`${specifier}.ts`, context.parentURL);
    if (existsSync(fileURLToPath(candidate))) return next(candidate.href, context);
  }
  return next(specifier, context);
} });

const { isPublishable, columns } = await import("../content/columns.ts");
const { columnPublishIssues, reviewMarkers } = await import("../lib/columnPublishCheck.ts");
const { publicColumn } = await import("../lib/publicColumn.ts");
const { normalizeForPublication } = await import("../lib/adminColumns.ts");
const { isColumnHeadingGroup } = await import("../lib/columnWebzine.ts");
const { columnToEditorDoc, editorDocToColumn, refreshSourceText, reconcileEditorDoc } = await import("../lib/columnEditorDoc.ts");

const base = () => ({
  status: "draft", slug: "900", categorySlug: "lifting", treatmentSlugs: ["xerf"], concerns: ["sagging"],
  title: "시험용 질문인가요?", summary: "시험용 요약입니다.", keyPoints: ["핵심 하나입니다."], key_sentences: [],
  shortAnswer: { eyebrow: "핵심 답변", title: "짧은 답입니다", body: ["짧은 답 본문입니다."] },
  photo: { label: "사진", caption: "사진", alt: "사진" },
  sections: [{ kind: "section", id: "one", no: "01", heading: "첫 섹션", body: ["첫 문단입니다.", "둘째 문단입니다."] }],
  judgement: { recommend: ["권합니다."], notRecommend: ["권하지 않습니다."] }, precautions: ["주의합니다."],
  faqs: [{ q: "질문 하나인가요?", a: "답 하나입니다." }], references: [], keywords: ["세르프"], author: "대표원장 이호", readMinutes: 1,
});
const make = (change) => { const column = base(); change(column); return column; };
// As saved by the editor: the document is stored with the column.
const stored = (column) => { const doc = columnToEditorDoc(column); return { ...column, editorDoc: reconcileEditorDoc(doc, column) }; };
const opens = (column) => isPublishable(normalizeForPublication(column, "2026-12-25"));
const levels = (column) => columnPublishIssues(column).map((issue) => `${issue.level}:${issue.title}`);
const blocks = (column) => columnPublishIssues(column).filter((issue) => issue.level === "block");

test("a complete column has nothing to fix", () => {
  assert.deepEqual(levels(base()), []);
  assert.ok(opens(base()));
});

test("[원장 확인] and [광고 검토] are recommendations and say what readers get", () => {
  const cases = [
    [(c) => c.sections[0].body.push("[원장 확인] 확인할 문단입니다."), "이 문단은 웹에 나오지 않아요"],
    [(c) => c.sections[0].body.push("광고 문단입니다. [광고 검토]"), "글은 그대로 나가고 표시만 숨겨져요"],
    [(c) => c.faqs.push({ q: "둘째인가요?", a: "[원장 확인] 아직입니다.", needsReview: true }), "이 질문은 웹에 나오지 않아요"],
    [(c) => c.faqs.push({ q: "셋째인가요?", a: "[원장 확인]", needsReview: true }), "이 질문은 웹에 나오지 않아요"],
    [(c) => c.faqs.push({ q: "넷째인가요?", a: "답입니다. [광고 검토]" }), "글은 그대로 나가고 표시만 숨겨져요"],
    [(c) => c.judgement.recommend.push("[원장 확인] 이런 분"), "이 항목은 웹에 나오지 않아요"],
    [(c) => { c.metaTitle = "검색 제목 [광고 검토]"; }, "검색 제목은 자동 제목으로 나가요"],
    [(c) => { c.title = "제목인가요? [광고 검토]"; }, "글은 그대로 나가고 표시만 숨겨져요"],
  ];
  for (const [change, note] of cases) for (const column of [make(change), stored(make(change))]) {
    const issues = columnPublishIssues(column);
    assert.equal(issues.length, 1, JSON.stringify(issues));
    assert.equal(issues[0].level, "warn");
    assert.equal(issues[0].note, note);
    assert.ok(opens(column));
  }
});

test("AI drafts follow the same rule", () => {
  assert.equal(blocks(make((c) => { c.draftOrigin = "ai"; c.sections[0].body.push("[원장 확인] 확인할 문단입니다."); })).length, 0);
});

test("empty parts, notes with an explanation and pages that would not open are required", () => {
  const cases = {
    "제목이 비어 있어요": (c) => { c.title = " "; },
    "짧은 답이 비어 있어요": (c) => { c.shortAnswer.body = [""]; },
    "본문이 비어 있어요": (c) => { c.sections[0].body = [""]; },
    "본문에 [원장 확인: 실제 경험 한 줄] 표시가 남아 있어요": (c) => c.sections[0].body.push("문장입니다.[원장 확인: 실제 경험 한 줄]"),
    "본문에 [핵심 답변 2~3줄] 표시가 남아 있어요": (c) => c.shortAnswer.body.push("[핵심 답변 2~3줄]"),
    "본문에 [본문] 표시가 남아 있어요": (c) => c.sections[0].body.push("[본문]"),
    "주의사항에 [원장 기준] 표시가 남아 있어요": (c) => c.precautions.push("[원장 기준]"),
    "원장 확인이 끝난 FAQ가 하나도 없어요": (c) => { c.faqs = [{ q: "질문인가요?", a: "답입니다.", needsReview: true }]; },
    "FAQ가 없어요": (c) => { c.faqs = []; },
    "FAQ 답변이 비어 있어요": (c) => c.faqs.push({ q: "빈 질문인가요?", a: "" }),
    "이 섹션의 문단이 모두 [원장 확인]이에요": (c) => c.sections.push({ kind: "section", id: "two", no: "02", heading: "둘째", body: ["[원장 확인] 하나.", "[원장 확인] 둘."] }),
    "이 섹션에 본문 문단이 없어요": (c) => c.sections.push({ kind: "section", id: "two", no: "02", heading: "둘째", body: [] }),
    "소제목이 비어 있어요": (c) => c.sections.push({ kind: "section", id: "two", no: "02", heading: "", body: ["글입니다."] }),
    "그림 설명이 비어 있어요": (c) => c.sections.push({ kind: "image", src: "/a.webp", alt: "그림", caption: "" }),
    "영상 제목·대본에 대괄호([ ]) 표시가 남아 있어요": (c) => { c.video = { src: "https://youtu.be/abc", transcript: "[음악] 안녕하세요" }; },
  };
  for (const [title, change] of Object.entries(cases)) for (const column of [make(change), stored(make(change))]) {
    const issues = blocks(column).map((issue) => issue.title.replace("대표 ", ""));
    assert.deepEqual(issues, [title]);
  }
});

test("an empty summary blocks only when nothing can stand in for it", () => {
  const column = make((c) => { c.summary = ""; });
  assert.deepEqual(levels(column), ["warn:칼럼 요약이 비어 있어요"]);
  assert.ok(opens(column));
  const none = make((c) => { c.summary = ""; c.keyPoints = []; c.shortAnswer.body = []; });
  assert.ok(blocks(none).some((issue) => issue.title === "칼럼 요약이 비어 있어요"));
  assert.ok(!opens(none));
});

test("whatever would answer 404 is blocked", () => {
  const values = ["", " ", "글입니다.", "[원장 확인]", "[원장 확인] 글.", "글 [광고 검토]", "[광고 검토]", "[원장 확인: 설명]", "글 [1]", "글[1]", "[본문]", "a[b [c]"];
  const places = [
    (c, v) => { c.title = v; }, (c, v) => { c.summary = v; }, (c, v) => c.keyPoints.push(v), (c, v) => c.shortAnswer.body.push(v), (c, v) => { c.shortAnswer.title = v; },
    (c, v) => { c.sections[0].heading = v; }, (c, v) => { c.sections[0].lead = v; }, (c, v) => { c.sections[0].body = [v]; }, (c, v) => c.sections[0].body.push(v), (c, v) => c.sections[0].body.push(`> ${v}`),
    (c, v) => c.sections[0].body.push(`글 **굵게**${v}`), (c, v) => { c.sections[0].table = { caption: v, head: ["구분", v], rows: [["행", v]] }; }, (c, v) => { c.sections[0].callout = { eyebrow: "A", title: "B", body: v }; },
    (c, v) => { c.sections[0].twoCol = { items: [{ eyebrow: "A", title: v, body: "C" }, { eyebrow: "A", title: "B", body: v }] }; }, (c, v) => { c.sections[0].en = v; },
    (c, v) => { c.sections[0].figure = { kind: "image", src: "/a.webp", alt: v, caption: v, source: v, pins: [{ x: 1, y: 1, label: v }] }; }, (c, v) => c.sections.push({ kind: "image", src: "/a.webp", alt: v, caption: v }),
    (c, v) => c.faqs.push({ q: "질문?", a: v }), (c, v) => c.faqs.push({ q: v, a: "답" }), (c, v) => c.faqs.push({ q: v, a: v, needsReview: true }), (c, v) => c.faqs.push({ q: "질문?", a: "답", summary: v }), (c, v) => { c.faqs = [{ q: "질문?", a: v }]; },
    (c, v) => c.judgement.recommend.push(v), (c, v) => c.precautions.push(v), (c, v) => { c.metaTitle = v; }, (c, v) => { c.authorGreeting = v; }, (c, v) => { c.photo.caption = v; }, (c, v) => c.keywords.push(v), (c, v) => { c.faqTitle = v; },
  ];
  let closed = 0;
  for (const place of places) for (const value of values) for (const column of [make((c) => place(c, value)), stored(make((c) => place(c, value)))]) {
    if (!opens(column)) { closed++; assert.ok(blocks(column).length, `404 without a reason: ${place} ${value}`); }
    else if (!blocks(column).length) {
      // and a published page never shows a note, nor turns empty
      const shown = publicColumn(normalizeForPublication(column, "2026-12-25"));
      assert.ok(!/\[(?:원장 확인|광고 검토)/.test(JSON.stringify(shown)), `${place} ${value}`);
      assert.ok(shown.title && shown.summary && shown.faqs.some((faq) => !faq.needsReview && faq.a));
    }
  }
  assert.ok(closed > 100);
});

test("a note written out in the editor does not live on in the stored document", () => {
  const column = make((c) => { c.sections[0].body = ["[원장 확인: 실제 경험 한 줄] 글입니다."]; });
  const doc = columnToEditorDoc(column);
  const paragraph = doc.content.find((node) => node.type === "columnSection").content[1];
  paragraph.content = [{ type: "text", text: "직접 쓴 글입니다." }];
  assert.ok(JSON.stringify(doc).includes("[원장 확인: "));
  assert.ok(!JSON.stringify(refreshSourceText(doc)).includes("[원장 확인"));
  const edited = editorDocToColumn(doc, column);
  assert.deepEqual(blocks({ ...edited, editorDoc: doc }), []);
  assert.ok(opens({ ...edited, editorDoc: reconcileEditorDoc(doc, edited) }));
});

test("public text: [광고 검토] keeps the text, [원장 확인] items are left out, addresses stay", () => {
  const shown = publicColumn(make((c) => {
    c.judgement = { recommend: ["하나 [광고 검토]", "[원장 확인] 둘"], notRecommend: ["[원장 확인] 셋"] };
    c.precautions = ["넷 [원장 확인]", "다섯"];
    c.metaTitle = "검색 [원장 확인]"; c.summary = "[원장 확인] 요약";
    c.sections[0].body = ["[광고 검토] 첫 글", "> 인용 [광고 검토]", "숨길 글 [원장 확인]"]; c.sections[0].bodyStyles = [null, { size: 20 }, { size: 30 }];
    c.sections[0].body.push("![그림 [광고 검토 ](/a.webp)");
    c.faqs = [{ q: "하나?", a: "[원장 확인] 답" }, { q: "둘?", a: "답 [광고 검토]" }];
  }));
  assert.deepEqual(shown.judgement, { recommend: ["하나"], notRecommend: [] });
  assert.deepEqual(shown.precautions, ["다섯"]);
  assert.equal(shown.metaTitle, undefined);
  assert.equal(shown.summary, "핵심 하나입니다.");
  assert.deepEqual(shown.sections[0].body, ["첫 글", "> 인용", "![그림](/a.webp)"]);
  assert.deepEqual(shown.sections[0].bodyStyles, [null, { size: 20 }, null]);
  assert.equal(shown.faqs.length, 2);
  assert.ok(shown.faqs[0].needsReview && !shown.faqs[0].a);
  assert.equal(shown.faqs[1].a, "답");
});

test("published columns without notes pass through unchanged", () => {
  for (const column of columns.filter(isPublishable)) {
    const { reviewNotes, ...source } = column; void reviewNotes;
    if (/\[(?:원장 확인|광고 검토)/.test(JSON.stringify(source))) continue;
    assert.deepEqual(JSON.parse(JSON.stringify(publicColumn(column))), JSON.parse(JSON.stringify(source)));
  }
  assert.deepEqual(reviewMarkers("보통 글[1] (괄호)"), []);
});

// A section's first paragraph is its lead: text there alone is enough.
test("a section is read from its lead and body together", () => {
  const two = (lead, body) => (c) => c.sections.push({ kind: "section", id: "two", no: "02", heading: "둘째", ...(lead === undefined ? {} : { lead }), body });
  const none = "이 섹션에 본문 문단이 없어요", waiting = "이 섹션의 문단이 모두 [원장 확인]이에요";
  const cases = [
    ["도입 문장입니다.", [], null], ["도입 문장입니다. [광고 검토]", [], null], ["도입 문장입니다.", ["[원장 확인] 아직입니다."], null], ["", ["글입니다."], null],
    ["[원장 확인] 아직입니다.", ["글입니다."], null], [undefined, ["글입니다."], null],
    [undefined, [], none], ["", [], none], [" ", [""], none], ["[광고 검토]", [], none], [undefined, ["[광고 검토]"], none], ["", ["> [광고 검토]"], none],
    ["[원장 확인] 아직입니다.", [], waiting], ["[원장 확인]", [], waiting], ["[원장 확인] 하나.", ["[원장 확인] 둘."], waiting],
  ];
  for (const [lead, body, title] of cases) for (const column of [make(two(lead, body)), stored(make(two(lead, body)))]) {
    const at = JSON.stringify([lead, body]);
    assert.deepEqual(blocks(column).map((issue) => issue.title), title ? [title] : [], at);
    assert.equal(opens(column), !title, at);
  }
  // as the only section of the article
  const only = make((c) => { c.sections = [{ kind: "section", id: "one", no: "01", heading: "하나", lead: "도입 문장입니다.", body: [] }]; });
  assert.deepEqual(blocks(only), []);
  assert.ok(opens(only) && isPublishable({ ...only, status: "published", publishedAt: "2026-12-25" }));
});

test("two paragraphs joined in the editor can be published", () => {
  const column = make((c) => { c.sections[0] = { ...c.sections[0], lead: "첫 문단입니다.", body: ["둘째 문단입니다."] }; });
  const doc = columnToEditorDoc(column);
  const section = doc.content.find((node) => node.type === "columnSection");
  const lead = section.content.find((node) => node.type === "lead"), next = section.content.find((node) => node.type === "paragraph");
  lead.content = [...lead.content, { type: "text", text: " " }, ...next.content];
  section.content = section.content.filter((node) => node !== next);
  const joined = editorDocToColumn(doc, column);
  assert.deepEqual([joined.sections[0].lead, joined.sections[0].body], ["첫 문단입니다. 둘째 문단입니다.", []]);
  const saved = { ...joined, editorDoc: reconcileEditorDoc(doc, joined) };
  assert.deepEqual(blocks(saved), []);
  assert.ok(opens(saved));
  assert.equal(publicColumn(saved).sections[0].lead, "첫 문단입니다. 둘째 문단입니다.");
  assert.equal(normalizeForPublication(make((c) => { c.sections[0].lead = "가".repeat(600); c.sections[0].body = []; }), "2026-12-25").readMinutes, 2);
});

test("a section with text in its lead is not a heading group", () => {
  const next = { kind: "section", id: "one-sub-1", no: "02", heading: "작은 제목", body: ["글입니다."] };
  const group = (lead) => isColumnHeadingGroup({ kind: "section", id: "one", no: "01", heading: "큰 제목", lead, body: [] }, next);
  assert.deepEqual([undefined, "", "도입입니다.", "[원장 확인] 도입입니다."].map(group), [true, true, false, false]);
});

test("the articles in the project open or stay closed as before", () => {
  assert.deepEqual(columns.filter(isPublishable).map((column) => column.slug),
    ["xerf-vs-thermage", "ulthera-prime-shots", "ulthera-low-volume-face", "thermage-vs-ulthera", "lifting-cold-compress"]);
});
