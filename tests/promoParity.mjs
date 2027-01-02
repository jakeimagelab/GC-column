// Patient page = editor: /promo and the page inside the editor's iframe must
// put every text, price, group and button in the same place, at the same
// width, on every tab. The editing aids may not move anything by a hair.
//
// Needs the dev server in admin preview mode (ADMIN_PREVIEW=1 next dev). The
// preview's own temporary file is set to the first values while this runs and
// put back afterwards; nothing is saved to the database.
//
//   npm run test:promo-parity [-- --base=http://localhost:3100]

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const args = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, "").split("=")));
const base = args.base ?? process.env.PARITY_BASE ?? "http://localhost:3100";
const chrome = process.env.PARITY_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const WIDTHS = [320, 360, 390, 393, 430, 768, 1440];
const PHONES = [320, 360, 390, 393, 430];
const preview = join(tmpdir(), `glory-promo-page-${createHash("sha256").update(process.cwd()).digest("hex").slice(0, 12)}.json`);

// Runs in the page: every line of text and every box, without the aids.
function measure() {
  const root = document.querySelector("[data-promo-page]");
  const skip = (element) => element.closest("[data-aid], [data-handle], [data-below]");
  const round = (value) => Math.round(value * 1000) / 1000;
  const spot = ({ left, top, width, height }) => [round(left), round(top + window.scrollY), round(width), round(height)];
  const texts = [], boxes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.data.trim() || skip(node.parentElement)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].map(spot);
    const { fontSize, fontWeight, fontFamily, color, letterSpacing } = getComputedStyle(node.parentElement);
    if (lines.length) texts.push({ text: node.data, lines, style: [fontSize, fontWeight, fontFamily, color, letterSpacing].join("|") });
  }
  for (const element of root.querySelectorAll("*")) {
    if (skip(element) || !element.getClientRects().length) continue;
    const { backgroundColor, borderTop, borderBottom, padding } = getComputedStyle(element);
    boxes.push({ tag: element.tagName, spot: spot(element.getBoundingClientRect()), style: [backgroundColor, borderTop, borderBottom, padding].join("|") });
  }
  const clipped = [...root.querySelectorAll("h1, h2, p, span, strong, s, b, a, button")]
    .filter((element) => !skip(element) && element.getClientRects().length && element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).overflowX === "hidden")
    .map((element) => element.textContent);
  return { texts, boxes, clipped, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
}

const before = existsSync(preview) ? readFileSync(preview) : null;
const data = JSON.parse(readFileSync("content/promo-initial.json", "utf8"));
writeFileSync(preview, JSON.stringify({ data, published: true, updated_at: new Date().toISOString() }), { mode: 0o600 });
const browser = await chromium.launch({ executablePath: chrome });
let differences = 0;
const wraps = new Map();
try {
  // The dev server builds each page on its first request.
  await Promise.all(["/promo", "/admin/promo", "/admin/promo/frame"].map((path) => fetch(base + path)));
  await Promise.all(WIDTHS.map(async (width) => {
    // In a 768px or wider window the editor edits in place; below that it is the phone editor.
    const size = { viewport: { width, height: 900 }, reducedMotion: "reduce" };
    const [page, editor] = await Promise.all([browser.newPage(size), browser.newPage(size)]);
    await Promise.all([page.goto(`${base}/promo`), editor.goto(`${base}/admin/promo`)]);
    const handle = await editor.waitForSelector("iframe");
    const frame = await handle.contentFrame();
    await frame.waitForSelector("[data-promo-page] [data-row]");
    // The same window for both: the editor's toolbar takes some of its height.
    await editor.addStyleTag({ content: "[data-promo-editor] iframe { height: 900px !important; }" });
    for (const [position, tab] of data.tabs.entries()) {
      const results = [];
      for (const view of [page, frame]) {
        await view.locator(`main > nav button`).nth(position).click();
        await view.waitForFunction((id) => document.querySelector(`[data-tab="${id}"]`).getClientRects().length > 0, tab.id);
        await view.evaluate(() => { window.scrollTo(0, 0); return document.fonts.ready; });
        // The page's fixed bar settles after the scroll.
        await view.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        results.push(await view.evaluate(measure));
      }
      const [patient, editing] = results;
      let count = 0;
      for (const key of ["texts", "boxes"]) {
        for (let at = 0; at < Math.max(patient[key].length, editing[key].length); at++) {
          const [a, b] = [JSON.stringify(patient[key][at]), JSON.stringify(editing[key][at])];
          if (a !== b && count++ < 3) console.log(`  ${a}\n  ${b}`);
        }
      }
      for (const [name, { clipped, overflow }] of [["환자", patient], ["편집", editing]]) {
        if (clipped.length || overflow > 0) { count++; console.log(`  ${name}: 잘림 ${JSON.stringify(clipped)}, 가로 넘침 ${overflow}px`); }
      }
      differences += count;
      if (PHONES.includes(width)) wraps.set(`${tab.id}:${width}`, patient.texts.map(({ text, lines }) => `${text}:${new Set(lines.map((line) => line[1])).size}`).join("/"));
      console.log(`${width}px ${tab.name}: 글자 ${patient.texts.length}, 상자 ${patient.boxes.length}, 차이 ${count}`);
    }
    await Promise.all([page.close(), editor.close()]);
  }));
} finally {
  await browser.close();
  if (before) writeFileSync(preview, before); else rmSync(preview, { force: true });
}
for (const { id, name } of data.tabs) {
  assert.equal(new Set(PHONES.map((width) => wraps.get(`${id}:${width}`))).size, 1, `${name}: 휴대폰 폭마다 줄바꿈이 다릅니다`);
}
assert.equal(differences, 0, "환자 페이지와 편집 화면의 위치가 다릅니다");
console.log("환자 페이지 = 편집 화면: 차이 0, 휴대폰 줄바꿈 같음");
