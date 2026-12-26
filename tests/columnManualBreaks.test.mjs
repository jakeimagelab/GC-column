import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import ts from "typescript";

// Line breaks set by hand in the title and the short answer (manualBreaks):
// the document edits themselves, on a made-up column. Nothing is saved.
const root = fileURLToPath(new URL("../", import.meta.url));
registerHooks({
  resolve(specifier, context, next) {
    const parent = context.parentURL?.startsWith("file:") ? fileURLToPath(context.parentURL) : "";
    const local = specifier.startsWith("@/") ? path.join(root, specifier.slice(2))
      : specifier.startsWith(".") && parent.startsWith(root) && !parent.includes("/node_modules/") ? path.resolve(path.dirname(parent), specifier) : null;
    const file = local && [local, `${local}.ts`, `${local}.tsx`].find((candidate) => existsSync(candidate) && /\.(?:tsx?|mjs|css)$/.test(candidate));
    return file ? { url: pathToFileURL(file).href, shortCircuit: true } : next(specifier, context);
  },
  load(url, context, next) {
    if (url.endsWith(".css")) return { format: "module", source: "export default new Proxy({}, { get: (_, key) => String(key) });", shortCircuit: true };
    if (url.endsWith(".tsx") && !url.includes("/node_modules/")) return {
      format: "module", shortCircuit: true,
      source: ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText,
    };
    return next(url, context);
  },
});

const { Schema } = await import("@tiptap/pm/model");
const { EditorState, Plugin, TextSelection } = await import("@tiptap/pm/state");
const { history, undo } = await import("@tiptap/pm/history");
const { breakKeyEdit, followBreaks, manualBreaksKey } = await import("../app/admin/columnManualBreaks.ts");
const { titleLayout, answerLayouts, manualBreakEdits } = await import("../lib/columnTextLayout.ts");
const { sanitizeEditorDoc, editorDocToColumn, columnToEditorDoc, reconcileEditorDoc, editorDocMismatch } = await import("../lib/columnEditorDoc.ts");
const { publicColumn } = await import("../lib/publicColumn.ts");
const { columns } = await import("../content/columns.ts");

const attrs = { manualBreaks: { default: false }, raw: { default: "" } };
const schema = new Schema({
  nodes: {
    doc: { content: "columnTitle shortAnswerBox columnSection*" },
    columnTitle: { content: "inline*", attrs }, shortAnswerTitle: { content: "inline*", attrs }, paragraph: { content: "inline*", attrs },
    shortAnswerBox: { content: "shortAnswerTitle paragraph*", attrs: { eyebrow: { default: "" } } }, columnSection: { content: "paragraph*" },
    hardBreak: { inline: true, group: "inline" }, text: { group: "inline" },
  },
  marks: { bold: {}, highlight: {} },
});
const context = { keys: [], verdictNames: [] };
const inline = (text) => text.split(/(\n)/).filter(Boolean).map((part) => part === "\n" ? { type: "hardBreak" } : { type: "text", text: part });
const block = (type, text) => ({ type, content: inline(text) });
const documentOf = (title, answerTitle, ...paragraphs) => ({ type: "doc", content: [block("columnTitle", title), { type: "shortAnswerBox", content: [block("shortAnswerTitle", answerTitle), ...paragraphs.map((text) => block("paragraph", text))] }] });
const TITLE = "가나다 300번,\n400번을 정할 때";
const LAST = "라마바 장비가 부담스럽다면,\n다른 장비를 고려할 수 있다.";

function editor(title = TITLE, answerTitle = "가나다 300번, 400번을 정할 때", ...paragraphs) {
  if (!paragraphs.length) paragraphs = ["첫 문단이다.", LAST];
  const plugin = new Plugin({
    key: manualBreaksKey,
    state: { init: () => null, apply: (tr, value) => tr.getMeta(manualBreaksKey)?.undoable ?? (tr.docChanged || tr.selectionSet ? null : value) },
    appendTransaction: (trs, before, after) => followBreaks(trs, before, after, context),
  });
  let state = EditorState.create({ doc: schema.nodeFromJSON(documentOf(title, answerTitle, ...paragraphs)), plugins: [history(), plugin] });
  const find = (index) => { const list = []; state.doc.descendants((node, pos) => { if (node.isTextblock) list.push({ node, pos }); }); return list.at(index); };
  const api = {
    get state() { return state; },
    text: (index) => find(index).node.textBetween(0, find(index).node.content.size, "", "\n"),
    manual: (index) => find(index).node.attrs.manualBreaks,
    dispatch: (tr) => { state = state.applyTransaction(tr).state; },
    select: (index, from, to = from) => { const start = find(index).pos + 1; api.dispatch(state.tr.setSelection(TextSelection.create(state.doc, start + from, start + to))); },
    // "|" of the text around the cursor
    at: (index) => { const { pos } = find(index); const text = api.text(index), offset = state.selection.from - pos - 1; return `${text.slice(0, offset)}|${text.slice(offset)}`; },
    press: (key) => { const tr = breakKeyEdit(state, key, context); if (tr) api.dispatch(tr); return !!tr; },
    type: (text) => api.dispatch(state.tr.insertText(text)),
    undo: () => undo(state, (tr) => api.dispatch(tr)),
  };
  return api;
}
const T = 0, A = 1, P1 = 2, P2 = 3;

// The lines a layout shows on a wide screen.
function shown(text, layout, wide = true) {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const kind = layout.breaks.find((item) => item.at === i)?.kind;
    out += text[i] !== "\n" ? text[i] : kind === "hard" || (kind === "soft" && wide) ? "\n" : " ";
    if (layout.ranges.some((range) => range.kind === "lineEnd" && range.to === i + 1)) out += "\n";
  }
  return out.split("\n").map((line) => line.trimEnd());
}

test("without the attribute the automatic breaks stay", () => {
  assert.deepEqual(shown("가나다 300번, 400번을 정할 때", titleLayout({ text: "가나다 300번, 400번을 정할 때" })), ["가나다 300번,", "400번을 정할 때"]);
  const { paragraphs } = answerLayouts({ text: "제목", marked: [] }, [{ text: LAST, marked: [] }], [], []);
  assert.deepEqual(shown(LAST, paragraphs[0]), [LAST.replace("\n", " ")]);
});

test("a manual block has only its own breaks, and keeps its no-break groups", () => {
  const joined = "가나다 300번, 400번을 정할 때";
  const layout = titleLayout({ text: joined, manual: true });
  assert.deepEqual(shown(joined, layout), [joined]);
  assert.ok(layout.ranges.some((range) => range.kind === "nb"));
  const { paragraphs } = answerLayouts({ text: "제목", marked: [] }, [{ text: LAST, marked: [], manual: true }], [], []);
  assert.deepEqual(shown(LAST, paragraphs[0]), LAST.split("\n"));
  assert.equal(paragraphs[0].verdict, true);
  assert.deepEqual(shown(LAST, paragraphs[0], false), [LAST.replace("\n", " ")], "mid-sentence breaks stay off on phones");
});

test("going manual moves no line: every sample keeps its lines and no-break groups", () => {
  const samples = [TITLE, "울쎄라, 몇 샷이 적당할까?", "리프팅, 왜?", "써마지FLX(Thermage FLX), 1,000샷이면 충분할까요? 원장이 답합니다", "가 나, 다\n라 마", "울쎄라 써마지는 관계가 아니라 \n보완 관계이다. \n\n따라서, 특성을 이해해야, 고를 수 있다."];
  for (const text of samples) {
    const auto = titleLayout({ text });
    let next = "", cursor = 0;
    for (const edit of manualBreakEdits(auto)) { next += text.slice(cursor, edit.from) + edit.text; cursor = edit.to; }
    next += text.slice(cursor);
    const manual = titleLayout({ text: next, manual: true });
    const groups = (value, layout) => layout.ranges.filter((range) => range.kind === "nb").map((range) => value.slice(range.from, range.to));
    assert.deepEqual(shown(next, manual), shown(text, auto), text);
    assert.deepEqual(groups(next, manual), groups(text, auto), text);
  }
});

test("Backspace at the start of an automatic line, Delete at the end of the one before", () => {
  for (const [key, offset, cursor] of [["Backspace", 10, "가나다 300번, |400번을 정할 때"], ["Delete", 9, "가나다 300번,| 400번을 정할 때"]]) {
    const e = editor(), before = e.state.doc;
    e.select(A, offset);
    assert.ok(e.press(key));
    assert.equal(e.at(A), cursor);
    assert.equal(e.manual(A), true);
    assert.equal(e.manual(T), false, "only that block changes");
    e.undo();
    assert.ok(e.state.doc.eq(before), "one undo goes back");
  }
});

test("joining keeps the title's other automatic breaks", () => {
  const e = editor("하나 둘, 셋 넷, 다섯 여섯, 일곱 여덟");
  e.select(T, 11);
  e.press("Backspace");
  assert.equal(e.text(T), "하나 둘,\n셋 넷, 다섯 여섯,\n일곱 여덟");
});

test("title: join at the comma, split again, spaces in and out", () => {
  const e = editor();
  e.select(T, 10);
  assert.ok(e.press("Backspace"));
  assert.equal(e.text(T), "가나다 300번, 400번을 정할 때");
  assert.equal(e.manual(T), true);
  e.type(" ");
  assert.equal(e.text(T), "가나다 300번,  400번을 정할 때");
  assert.equal(titleLayout({ text: e.text(T), manual: true }).ranges.filter((range) => range.kind === "lineEnd").length, 0, "no automatic break comes back");
  e.dispatch(e.state.tr.delete(e.state.selection.from - 1, e.state.selection.from));
  assert.ok(e.press("Enter"));
  assert.equal(e.at(T), "가나다 300번,\n|400번을 정할 때");
  assert.ok(e.press("Delete") === false, "an ordinary key press is left to the editor");
});

test("conclusion: a break after the comma, and back", () => {
  const e = editor(), before = e.state.doc;
  assert.equal(e.manual(P2), false);
  e.select(P2, 5);
  assert.ok(e.press("Enter"));
  assert.equal(e.text(P2), "라마바 장\n비가 부담스럽다면, 다른 장비를 고려할 수 있다.");
  e.undo();
  assert.ok(e.state.doc.eq(before));
  e.select(P2, 16);
  e.press("Enter");
  assert.equal(e.at(P2), "라마바 장비가 부담스럽다면,\n|다른 장비를 고려할 수 있다.");
  assert.equal(e.manual(P2), true);
  assert.equal(e.manual(P1), false);
});

test("Backspace right after a break inside a word restores the word", () => {
  const e = editor();
  e.select(P1, 1);
  e.press("Enter");
  assert.equal(e.text(P1), "첫\n문단이다.");
  e.undo();
  e.select(P1, 3);
  e.press("Enter");
  assert.equal(e.text(P1), "첫 문\n단이다.");
  e.press("Backspace");
  assert.equal(e.text(P1), "첫 문단이다.");
});

test("empty lines go one at a time", () => {
  const e = editor("가나 다라\n\n마바 사아");
  e.select(T, 7);
  e.press("Backspace");
  assert.equal(e.at(T), "가나 다라\n|마바 사아");
  e.press("Backspace");
  assert.equal(e.at(T), "가나 다라 |마바 사아");
});

test("typing over, deleting or pasting a break turns the block manual in the same undo step", () => {
  const e = editor("하나 둘, 셋 넷, 다섯 여섯"), before = e.state.doc;
  e.select(T, 3, 7); // "둘, 셋"
  e.type("가");
  assert.equal(e.text(T), "하나 가 넷,\n다섯 여섯");
  assert.equal(e.manual(T), true);
  e.undo();
  assert.ok(e.state.doc.eq(before));
  e.dispatch(e.state.tr.delete(6, 7)); // just the space of the automatic break
  assert.equal(e.text(T), "하나 둘, 셋 넷,\n다섯 여섯");
  e.undo();
  e.dispatch(e.state.tr.replaceWith(3, 3, schema.nodes.hardBreak.create()));
  assert.equal(e.text(T), "하나\n 둘,\n셋 넷,\n다섯 여섯");
});

test("ordinary edits, a retyped title and other blocks stay automatic", () => {
  const e = editor();
  e.select(A, 3); e.type("라");
  e.select(A, 0, e.text(A).length); e.type("새 제목은, 이렇게 바뀐다");
  assert.equal(e.manual(A), false);
  e.dispatch(e.state.tr.replaceWith(0, e.state.doc.content.size, schema.nodeFromJSON(documentOf(TITLE, "다른 제목, 다른 줄", LAST)).content));
  for (const index of [T, A, P1]) assert.equal(e.manual(index), false, "opening another version");
});

test("the attribute survives saving, reloading and publishing", () => {
  const base = { ...columns[0], editorDoc: undefined };
  const doc = columnToEditorDoc(base);
  const [title, answer] = doc.content;
  title.content = inline("가나다 300번, 400번을 정할 때"); title.attrs.manualBreaks = true;
  const last = answer.content.filter((node) => node.type === "paragraph").at(-1);
  last.content = inline(LAST); last.attrs.manualBreaks = true;
  answer.content[0].attrs.manualBreaks = "yes"; // not a value the editor writes
  const clean = sanitizeEditorDoc(JSON.parse(JSON.stringify(doc)));
  const column = editorDocToColumn(clean, base);
  const saved = JSON.parse(JSON.stringify({ ...column, editorDoc: reconcileEditorDoc(clean, column) }));
  assert.equal(editorDocMismatch(saved), false);
  for (const view of [saved, publicColumn(saved)]) {
    const [first, box] = columnToEditorDoc(view).content;
    assert.equal(first.attrs.manualBreaks, true);
    assert.equal(box.content[0].attrs?.manualBreaks, undefined);
    assert.equal(box.content.filter((node) => node.type === "paragraph").at(-1).attrs.manualBreaks, true);
  }
});
