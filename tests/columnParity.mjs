// Editor = page check: every published column is drawn in the editor and on
// its public page, and the article (cover, then each block of the body) must
// be the same image, pixel for pixel:
//   (a) editor, PC view            vs  /column/[slug] in a 1440px window
//   (b) editor, 모바일 view, 390px  vs  /column/[slug] in a 390px window
//       (and the editor's other phone widths, 430 and 768px)
//
// Needs the dev server in admin preview mode (ADMIN_PREVIEW=1 next dev).
// Published columns are read with the public key, opened in the editor as
// temporary local preview drafts (removed afterwards) and nothing is saved:
// every request other than GET is blocked.
//
//   npm run test:parity [-- --base=http://localhost:3100 --slug=xerf-vs-thermage]
//   npm run test:parity -- --draft=<local preview draft id>
//     (a draft: the editor against the draft's preview page)

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";

const args = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, "").split("=")));
const base = args.base ?? process.env.PARITY_BASE ?? "http://localhost:3100";
const chrome = process.env.PARITY_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const out = join(tmpdir(), "column-parity");
const drafts = join(tmpdir(), `glory-ai-drafts-${createHash("sha256").update(process.cwd()).digest("hex").slice(0, 16)}`);

function publicEnv() {
  const env = { ...process.env };
  try {
    for (const line of readFileSync(".env.local", "utf8").split("\n")) {
      const match = /^(NEXT_PUBLIC_SUPABASE_(?:URL|ANON_KEY))=(.*)$/.exec(line.trim());
      if (match && !env[match[1]]) env[match[1]] = match[2].trim().replace(/^"|"$/g, "");
    }
  } catch { /* use the environment */ }
  return env;
}

async function publishedColumns() {
  const env = publicEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) throw new Error("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY가 필요합니다.");
  const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const { data, error } = await client.from("columns").select("slug,data").eq("status", "published").order("slug");
  if (error) throw new Error(error.message);
  return data.filter((row) => !args.slug || row.slug === args.slug);
}

// What only the editor draws (editing aids) or what may differ in loading
// (pictures, motion) is left out of both pictures.
const SHARED_CSS = `
  html { scroll-behavior: auto !important; }
  img, video, picture, canvas, iframe { visibility: hidden !important; }
  *, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }
  ::selection { background: transparent !important; }
`;
const EDITOR_CSS = `
  [data-web-hidden] { display: none !important; }
  [data-editor-aid] { visibility: hidden !important; }
  [data-editor-empty]::before { content: none !important; }
  ::highlight(column-ad-warning) { text-decoration: none !important; }
  .ProseMirror-gapcursor, .ProseMirror-selectednode { outline: none !important; }
  [class*="editableView"] { background: none !important; box-shadow: none !important; }
`;

async function prepare(page, css) {
  await page.addStyleTag({ content: SHARED_CSS + css });
  await page.evaluate(async () => {
    (document.activeElement)?.blur?.();
    window.getSelection()?.removeAllRanges();
    // Fixed and sticky things over the article (home link, scroll nav,
    // floating video, editor toolbar) are not part of the article.
    const article = (el) => el.closest("[data-detail-hero], [data-editor-chunk]");
    for (const el of document.querySelectorAll("body *")) {
      const position = getComputedStyle(el).position;
      if ((position === "fixed" || position === "sticky") && !article(el)) el.style.setProperty("visibility", "hidden", "important");
    }
    await document.fonts.ready;
  });
  await page.waitForTimeout(400);
}

async function regions(page, root) {
  return page.evaluate((rootSelector) => {
    const scope = document.querySelector(rootSelector);
    const hero = document.querySelector("[data-detail-hero]");
    const chunks = [...(scope?.querySelectorAll(":scope > [data-editor-chunk]") ?? [])];
    return [hero, ...chunks].filter(Boolean).map((el, index) => {
      const rect = el.getBoundingClientRect();
      return { index, name: index === 0 ? "hero" : el.getAttribute("data-editor-chunk"), x: Math.round(rect.left + scrollX), y: Math.round(rect.top + scrollY), width: Math.round(rect.width), height: Math.round(rect.height) };
    });
  }, root);
}

// Both pages are captured whole; each block is cut out of the capture.
async function compare(diffPage, a, b) {
  return diffPage.evaluate(async ([left, leftRect, right, rightRect]) => {
    const load = (data) => new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = reject; image.src = `data:image/png;base64,${data}`; });
    const [x, y] = await Promise.all([load(left), load(right)]);
    const width = Math.max(leftRect.width, rightRect.width), height = Math.max(leftRect.height, rightRect.height);
    const encode = async (canvas) => {
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
      let binary = ""; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(binary);
    };
    const crops = [];
    const pixels = (image, rect) => { const canvas = new OffscreenCanvas(width, height); const context = canvas.getContext("2d"); context.fillStyle = "#ff00ff"; context.fillRect(0, 0, width, height); context.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height); crops.push(canvas); return context.getImageData(0, 0, width, height); };
    const p = pixels(x, leftRect), q = pixels(y, rightRect);
    const diff = new OffscreenCanvas(width, height), dc = diff.getContext("2d"), out = dc.createImageData(width, height);
    let different = 0, firstY = -1;
    for (let i = 0; i < p.data.length; i += 4) {
      const delta = Math.max(Math.abs(p.data[i] - q.data[i]), Math.abs(p.data[i + 1] - q.data[i + 1]), Math.abs(p.data[i + 2] - q.data[i + 2]));
      if (delta > 24) { different++; if (firstY < 0) firstY = Math.floor(i / 4 / width); out.data.set([230, 30, 60, 255], i); }
      else { const v = 255 - (255 - p.data[i + 1]) * 0.25; out.data.set([v, v, v, 255], i); }
    }
    dc.putImageData(out, 0, 0);
    const sameSize = leftRect.width === rightRect.width && leftRect.height === rightRect.height;
    if (sameSize && !different) return { sameSize, different };
    return { sameSize, size: [leftRect.width, leftRect.height, rightRect.width, rightRect.height], different, firstY, diff: await encode(diff), left: await encode(crops[0]), right: await encode(crops[1]) };
  }, [a.image, a.rect, b.image, b.rect]);
}

async function capture(page) {
  return (await page.screenshot({ fullPage: true, animations: "disabled", caret: "hide" })).toString("base64");
}

const modes = [
  { name: "pc", label: "PC 1440", web: { width: 1440, height: 900 } },
  { name: "mobile", label: "모바일 390", web: { width: 390, height: 844 }, device: 390 },
  { name: "mobile430", label: "모바일 430", web: { width: 430, height: 932 }, device: 430 },
  { name: "tablet768", label: "모바일 768", web: { width: 768, height: 1024 }, device: 768 },
];

const rows = args.draft
  ? [{ draft: args.draft, slug: `draft-${args.draft.slice(-4)}`, data: JSON.parse(readFileSync(join(drafts, `${args.draft}.json`), "utf8")).data }]
  : await publishedColumns();
if (!rows.length) throw new Error("비교할 발행 칼럼이 없습니다.");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
mkdirSync(drafts, { recursive: true, mode: 0o700 });
const written = [];
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const failures = [];
const skipped = [];
try {
  const diffContext = await browser.newContext();
  const diffPage = await diffContext.newPage();
  for (const [n, row] of rows.entries()) {
    const id = row.draft ?? `eeeeeeee-0000-4000-8000-${String(n + 1).padStart(12, "0")}`;
    if (!row.draft) {
      const file = join(drafts, `${id}.json`);
      writeFileSync(file, JSON.stringify({ id, slug: row.slug, title: row.data.title, status: "draft", category_slug: row.data.categorySlug, updated_at: new Date().toISOString(), published_at: null, data: row.data }), { mode: 0o600 });
      written.push(file);
    }
    for (const mode of modes) {
      const open = async (viewport) => {
        const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: "reduce" });
        await context.route("**/*", (route) => ["GET", "HEAD"].includes(route.request().method()) ? route.continue() : route.abort());
        return { context, page: await context.newPage() };
      };
      const web = await open(mode.web);
      await web.page.goto(row.draft ? `${base}/admin/columns/${id}/preview/frame` : `${base}/column/${encodeURIComponent(row.slug)}`, { waitUntil: "networkidle" });
      await prepare(web.page, "");
      const editor = await open({ width: 1440, height: 900 });
      await editor.page.goto(`${base}/admin/columns/${id}/edit?frame=1`, { waitUntil: "networkidle" });
      await editor.page.waitForSelector(".ProseMirror [data-editor-chunk]");
      if (mode.device) {
        await editor.page.getByRole("group", { name: "화면 폭" }).getByRole("button", { name: "모바일" }).click();
        await editor.page.getByRole("group", { name: "휴대폰 폭" }).getByRole("button", { name: String(mode.device) }).click();
        await editor.page.waitForSelector(`[data-device-width="${mode.device}"]`);
      }
      // A column saved without a short answer: the editor fills one in from
      // the summary (to be saved by the author) and the page shows none yet,
      // so that box is left out of the editor's picture.
      const prefilled = !row.data.shortAnswer?.title?.trim() && !row.data.shortAnswer?.body?.some((line) => line.trim());
      await prepare(editor.page, EDITOR_CSS + (prefilled ? `[data-editor-chunk="answer"] #ans { display: none !important; }` : ""));
      if (prefilled) skipped.push(`${row.slug}: 저장되지 않은 핵심 답변(편집기 기본값) 박스`);
      const left = await regions(editor.page, ".ProseMirror");
      const right = await regions(web.page, "[data-article-body]");
      const names = (list) => list.map((item) => item.name).join(", ");
      if (names(left) !== names(right)) failures.push(`${row.slug} ${mode.label}: 블록 구성이 다릅니다 (편집 ${names(left)} / 웹 ${names(right)})`);
      const [editorImage, webImage] = [await capture(editor.page), await capture(web.page)];
      for (const region of right) {
        if (!left[region.index]) continue;
        const result = await compare(diffPage, { image: editorImage, rect: left[region.index] }, { image: webImage, rect: region });
        if (!result.sameSize || result.different > 0) {
          const stem = join(out, `${row.slug}-${mode.name}-${region.index}-${region.name}`);
          writeFileSync(`${stem}-editor.png`, Buffer.from(result.left, "base64"));
          writeFileSync(`${stem}-web.png`, Buffer.from(result.right, "base64"));
          writeFileSync(`${stem}-diff.png`, Buffer.from(result.diff, "base64"));
          failures.push(`${row.slug} ${mode.label} ${region.name}: ${result.sameSize ? "" : `크기 편집 ${result.size[0]}×${result.size[1]} / 웹 ${result.size[2]}×${result.size[3]}, `}다른 픽셀 ${result.different}${result.firstY >= 0 ? ` (첫 차이 y=${result.firstY})` : ""} → ${stem}-diff.png`);
        }
      }
      console.log(`${failures.length ? "…" : "✓"} ${row.slug} ${mode.label}: ${right.length}개 영역`);
      await web.context.close();
      await editor.context.close();
    }
  }
} finally {
  await browser.close();
  for (const file of written) rmSync(file, { force: true });
}

if (skipped.length) console.log(`\n비교 제외:\n${[...new Set(skipped)].map((line) => `- ${line}`).join("\n")}`);
if (failures.length) {
  console.error(`\n편집 화면과 웹이 다릅니다 (${failures.length}):\n${failures.map((line) => `- ${line}`).join("\n")}`);
  process.exit(1);
}
console.log(`\n✓ ${rows.length}개 칼럼, PC·모바일 모두 편집 화면 = 웹`);
