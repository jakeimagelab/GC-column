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

const crop = await import("../lib/columnCrop.ts");
const { sanitizeEditorDoc, editorDocToColumn, columnToEditorDoc } = await import("../lib/columnEditorDoc.ts");
const { publicColumn } = await import("../lib/publicColumn.ts");
const { columns } = await import("../content/columns.ts");

const wide = { width: 1800, height: 1200 }, tall = { width: 1200, height: 1800 };
const inside = (box, picture) => box.x >= -1e-6 && box.y >= -1e-6 && box.x + box.width <= picture.width + 1e-6 && box.y + box.height <= picture.height + 1e-6;
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} ≈ ${b}`);

test("a ratio is taken as large as possible, in the middle", () => {
  for (const picture of [wide, tall]) for (const { ratio } of crop.cropRatios.filter((item) => item.ratio)) {
    const box = crop.fitRatio(picture, ratio);
    near(box.width / box.height, ratio);
    assert.ok(inside(box, picture) && (Math.abs(box.width - picture.width) < 1e-6 || Math.abs(box.height - picture.height) < 1e-6));
    near(box.x * 2 + box.width, picture.width); near(box.y * 2 + box.height, picture.height);
  }
});

test("dragging anything anywhere stays inside, large enough and in ratio", () => {
  let seed = 7; const random = (low, high) => { seed = seed * 16807 % 2147483647; return low + seed / 2147483647 * (high - low); };
  for (const picture of [wide, tall, { width: 150, height: 90 }]) for (const { ratio } of crop.cropRatios) {
    let box = ratio ? crop.fitRatio(picture, ratio) : crop.fullBox(picture);
    for (let i = 0; i < 1500; i++) {
      const handle = { x: Math.round(random(-1, 1)), y: Math.round(random(-1, 1)) };
      const dx = random(-2500, 2500), dy = random(-2500, 2500), before = box;
      box = handle.x || handle.y ? crop.resizeBox(box, handle, dx, dy, picture, ratio) : crop.moveBox(box, dx, dy, picture);
      assert.ok(inside(box, picture), JSON.stringify({ picture, ratio, before, box }));
      if (ratio) near(box.width / box.height, ratio, 1e-6);
      if (!ratio || Math.min(picture.width, picture.height * ratio) > 200) assert.ok(Math.min(box.width, box.height) >= crop.minCropSide(picture) - 1e-6);
      // the side that is not held does not move
      if (handle.x > 0) near(box.x, before.x); if (handle.x < 0) near(box.x + box.width, before.x + before.width);
      if (handle.y > 0) near(box.y, before.y); if (handle.y < 0) near(box.y + box.height, before.y + before.height);
      assert.ok(crop.checkedCrop({ ...crop.roundBox(box, picture), ratio: "free" }, picture));
    }
  }
});

test("pins point at the same spot, the ones cut away are counted", () => {
  const pins = [{ x: 50, y: 50, label: "가운데" }, { x: 2, y: 2, label: "모서리" }, { x: 25, y: 25, label: "경계" }];
  const box = { x: 450, y: 300, width: 900, height: 600 };
  const moved = crop.movePins(pins, crop.fullBox(wide), box);
  assert.deepEqual(moved, { pins: [{ x: 50, y: 50, label: "가운데" }, { x: 0, y: 0, label: "경계" }], lost: 1 });
  const back = crop.movePins(moved.pins, box, crop.fullBox(wide));
  assert.deepEqual(back, { pins: [pins[0], pins[2]], lost: 0 });
});

test("the server's check refuses anything outside the picture", () => {
  const good = { x: 10, y: 10, width: 100, height: 100, ratio: "1:1" };
  assert.deepEqual(crop.checkedCrop({ ...good, extra: 1 }, wide), good);
  for (const bad of [null, "x", { ...good, x: -1 }, { ...good, x: 1701 }, { ...good, y: 1101 }, { ...good, width: 0 }, { ...good, width: 1801 }, { ...good, width: 1.5 }, { ...good, height: NaN }, { ...good, x: "10" }, { ...good, ratio: "4:3" }]) assert.throws(() => crop.checkedCrop(bad, wide), JSON.stringify(bad));
  assert.throws(() => crop.checkedCropDetails({ original: { src: "/a.webp", ...wide } }));
  assert.throws(() => crop.checkedCropDetails({ crop: good }));
  assert.deepEqual(crop.checkedCropDetails({}), {});
});

test("large crops are stored no larger than uploads", () => {
  assert.deepEqual(crop.croppedSize({ width: 4800, height: 3200 }), { width: 2400, height: 1600 });
  assert.deepEqual(crop.croppedSize({ width: 1600, height: 1067 }), { width: 1600, height: 1067 });
});

test("the original and the crop survive saving, and never reach the web", () => {
  const original = { src: "/uploads/original.webp", ...wide }, area = { x: 0, y: 0, width: 900, height: 600, ratio: "3:2" };
  const figure = (name) => ({ src: `/uploads/${name}.webp`, alt: "대체", caption: "캡션", size: "small", source: "자료", width: 900, height: 600, aiGenerated: true, pins: [{ x: 1, y: 2, label: "핀" }], original, crop: area });
  const base = columns.find((column) => column.sections.some((section) => section.kind !== "image"));
  const section = base.sections.find((item) => item.kind !== "image");
  const column = { ...base, editorDoc: undefined, sections: [
    { ...section, body: ["문단입니다.", "![대체](/uploads/inline.webp)", "끝 문단입니다."], inlineFigures: [figure("inline")], figure: { kind: "image", ...figure("attached") } },
    { kind: "image", ...figure("alone"), ratio: "original" },
  ] };
  const doc = sanitizeEditorDoc(JSON.parse(JSON.stringify(columnToEditorDoc(column))));
  const again = editorDocToColumn(doc, column);
  const kept = [again.sections[0].inlineFigures, again.sections[0].figure ?? [], again.sections[1]].flat();
  assert.equal(JSON.stringify(again).includes("inline.webp"), true);
  const figures = JSON.stringify(again.sections).match(/"original":\{/g)?.length;
  assert.equal(figures, 3); assert.ok(kept.length >= 2);
  assert.ok(!/original\.webp|"crop":/.test(JSON.stringify(publicColumn({ ...again, editorDoc: doc }))));
  const broken = structuredClone(doc);
  (function walk(node) { if (node.attrs?.data?.crop) node.attrs.data.crop.x = 5000; node.content?.forEach(walk); })(broken);
  assert.throws(() => sanitizeEditorDoc(broken));
});
