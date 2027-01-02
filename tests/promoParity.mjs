// Patient page = editor: /promo and the page inside the editor's iframe must
// put every text, price, group and button in the same place, at the same
// width, on every tab: the first values' list tabs, and cards one to four in a
// row with two and five treatments, combinations, long names, notes, 정가 and
// several groups. The editing aids may not move anything by a hair. Then the
// first values as they are: patients get no hidden tab, not even in the source.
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
const WIDTHS = [320, 360, 390, 393, 430, 768, 1024, 1440];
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
  // A card holds everything written on it.
  for (const card of root.querySelectorAll("[data-columns] [data-row]")) {
    if (!card.getClientRects().length) continue;
    const { paddingLeft, paddingRight } = getComputedStyle(card), { left, right } = card.getBoundingClientRect();
    for (const element of card.querySelectorAll("span, strong, s, b, u, small, a")) {
      const box = element.getBoundingClientRect();
      if (!skip(element) && (box.left < left + parseFloat(paddingLeft) - 1 || box.right > right - parseFloat(paddingRight) + 1)) clipped.push(element.textContent);
    }
  }
  return { texts, boxes, clipped, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
}

const before = existsSync(preview) ? readFileSync(preview) : null;
const initial = JSON.parse(readFileSync("content/promo-initial.json", "utf8"));
const show = (page) => writeFileSync(preview, JSON.stringify({ data: page, published: true, updated_at: new Date().toISOString() }), { mode: 0o600 });

const option = (name, size) => ({ option: initial.treatments.find((entry) => entry.name === name).options.find((entry) => entry.label === size).id });
const compositions = [
  { items: [option("울쎄라피 프라임", "400샷")], price: 1_290_000, note: "" },
  { items: [option("울쎄라", "400샷"), option("써마지", "600샷")], price: 2_750_000, note: "" },
  { items: [option("울쎄라피 프라임", "400샷"), option("아이 써마지", "450샷"), { service: initial.services[0].id }], price: 2_490_000, note: "이중턱, 턱라인" },
  { items: [option("바디 온다", "300kJ")], price: 1_990_000, note: "" },
  { items: [option("밀리핏", ""), option("티타늄", "100kJ")], price: 690_000, note: "" },
];
function cardTab(columns, counts) {
  const groups = counts.map((count, group) => ({
    id: `card-s${columns}-${group}`, title: `카드 묶음 ${group + 1}`, includedServices: group ? initial.services.map(({ id }) => id) : [],
    rows: compositions.slice(0, count).map((row, at) => ({ ...row, id: `card-r${columns}-${group}-${at}` })),
  }));
  return { ...initial.tabs[0], id: `card-${columns}`, name: `카드 ${columns}`, note: columns % 2 ? "1월 31일까지" : "", columns, showDiscount: true, visible: true, groups };
}
// The links come from the site's settings, which the preview does not have.
async function withContact(page) {
  await page.route(/\/promo$/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/(\\?"(?:kakaoUrl|reserveUrl)\\?":\\?")(?=\\?")/g, "$1https://example.com/");
    await route.fulfill({ response, body });
  });
}
const data = { ...initial, tabs: [...initial.tabs.map((tab) => ({ ...tab, visible: true })), cardTab(1, [2]), cardTab(2, [5, 2]), cardTab(3, [5]), cardTab(4, [5])] };
show(data);
// A page answered by withContact may still reach the dev server it came from.
const browser = await chromium.launch({ executablePath: chrome, args: ["--disable-features=LocalNetworkAccessChecks"] });
let differences = 0;
const wraps = new Map();
try {
  // The dev server builds each page on its first request.
  await Promise.all(["/promo", "/admin/promo", "/admin/promo/frame"].map((path) => fetch(base + path)));
  await Promise.all(WIDTHS.map(async (width) => {
    // In a 768px or wider window the editor edits in place; below that it is the phone editor.
    const size = { viewport: { width, height: 900 }, reducedMotion: "reduce" };
    const [page, editor] = await Promise.all([browser.newPage(size), browser.newPage(size)]);
    await Promise.all([page, editor].map(withContact));
    await Promise.all([page.goto(`${base}/promo`), editor.goto(`${base}/admin/promo`)]);
    const handle = await editor.waitForSelector("iframe");
    const frame = await handle.contentFrame();
    await frame.waitForSelector("[data-promo-page] [data-row]");
    await Promise.all([page, frame].map((view) => view.waitForFunction(() => document.querySelector("[data-row] a"))));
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

  show(initial);
  const source = await (await fetch(`${base}/promo`)).text();
  const [open] = initial.tabs, hidden = initial.tabs.filter((tab) => !tab.visible);
  // Each with the key it has in the data: the site's own texts, sent with every page, use the same words.
  const has = ([key, text]) => source.includes(`${key}\\":\\"${text}\\"`);
  const used = new Set(open.groups.flatMap((group) => group.rows.flatMap((row) => row.items.map((item) => item.option))));
  const unused = initial.treatments.flatMap((entry) => entry.options.map(({ id }) => id)).filter((id) => !used.has(id));
  for (const text of [
    ...hidden.flatMap((tab) => [["id", tab.id], ["title", tab.title],
      ...tab.groups.flatMap((group) => [["id", group.id], ["title", group.title], ...group.rows.map(({ id }) => ["id", id])])]),
    ...unused.map((id) => ["id", id]),
  ]) {
    assert.ok(!has(text), `숨긴 탭이 페이지 소스에 있습니다: ${text[1]}`);
  }
  assert.ok([["id", open.id], ["title", open.title], ...[...used].map((id) => ["id", id])].every(has), "보이는 탭이 없습니다");
  for (const width of [393, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(`${base}/promo`);
    assert.equal(await page.locator("main > nav").count(), 0, "탭이 하나면 탭 줄이 없어야 합니다");
    assert.equal(await page.locator("main > section").count(), 1);
    await page.goto(`${base}/admin/promo`);
    const frame = await (await page.waitForSelector("iframe")).contentFrame();
    await frame.waitForSelector("[data-promo-page] [data-row]");
    const marks = await frame.locator("main > nav button").evaluateAll((buttons) => buttons.map((button) => getComputedStyle(button, "::after").content));
    assert.deepEqual(marks.map((mark) => mark.includes("숨김")), initial.tabs.map((tab) => !tab.visible), "숨김 표시");
    await page.close();
  }
  console.log("숨긴 탭: 환자 페이지 소스에 없음, 편집 화면에는 숨김으로 표시");
} finally {
  await browser.close();
  if (before) writeFileSync(preview, before); else rmSync(preview, { force: true });
}
for (const { id, name } of data.tabs) {
  assert.equal(new Set(PHONES.map((width) => wraps.get(`${id}:${width}`))).size, 1, `${name}: 휴대폰 폭마다 줄바꿈이 다릅니다`);
}
assert.equal(differences, 0, "환자 페이지와 편집 화면의 위치가 다릅니다");
console.log("환자 페이지 = 편집 화면: 차이 0, 휴대폰 줄바꿈 같음");
