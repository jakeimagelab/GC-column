// Drives real column detail pages in a headless browser at 375/390/430/768/1440px
// and checks the four acceptance criteria for the 구절 line-break rework:
//   1. no element overflows the viewport
//   2. no .nb group carries a trailing space inside it (the production bug)
//   3. no clause line starts with a bound particle that should have glued back
//   4. no clause line breaks inside an unbalanced set of parentheses
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

await mkdir("output/verify", { recursive: true });

const baseUrl = process.env.SHOTS_BASE_URL || "http://127.0.0.1:3000";
const widths = [375, 390, 430, 768, 1440];
const slugs = ["xerf-vs-thermage", "ulthera-prime-shots", "ulthera-low-volume-face", "thermage-vs-ulthera", "lifting-cold-compress"];
const FORBIDDEN_LINE_START = ["처럼", "게", "것", "거", "수", "때", "데", "듯", "뿐", "만큼", "대로", "입니다", "이다", "같은", "중", "등"];

function checkExpression() {
  return `(() => {
    const issues = [];
    const root = document.documentElement;
    if (root.scrollWidth > window.innerWidth + 1) issues.push({ type: "overflow", detail: 'page scrollWidth ' + root.scrollWidth + ' > viewport ' + window.innerWidth });
    for (const element of document.querySelectorAll("[data-article-body] *")) {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && (rect.left < -1 || rect.right > window.innerWidth + 1)) {
        issues.push({ type: "overflow", detail: (element.className || element.tagName) + ' left=' + Math.round(rect.left) + ' right=' + Math.round(rect.right) });
      }
    }
    for (const nb of document.querySelectorAll("[data-article-body] .nb")) {
      const text = nb.textContent || "";
      if (/\\s$/.test(text) || /^\\s/.test(text) || !text.trim()) issues.push({ type: "nb-space", detail: JSON.stringify(text) });
    }
    for (const line of document.querySelectorAll("[data-article-body] .sl")) {
      const text = (line.textContent || "").trim();
      if (!text) continue;
      const firstWord = text.split(/\\s+/)[0] || "";
      if (${JSON.stringify(FORBIDDEN_LINE_START)}.includes(firstWord)) issues.push({ type: "line-start", detail: JSON.stringify(text.slice(0, 20)) });
      const opens = (text.match(/[([（]/g) ?? []).length;
      const closes = (text.match(/[)\\]）]/g) ?? []).length;
      if (opens !== closes) issues.push({ type: "paren-break", detail: JSON.stringify(text.slice(0, 40)) });
    }
    return issues;
  })()`;
}

async function openBrowser() {
  try {
    return await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
  } catch {
    return await chromium.launch({ headless: true });
  }
}

async function main() {
  const browser = await openBrowser();
  const allIssues = [];
  let exampleShot = null;

  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 1400 } });
    for (const slug of slugs) {
      const response = await page.goto(`${baseUrl}/column/${slug}`, { waitUntil: "networkidle" });
      if (!response || !response.ok()) { allIssues.push({ width, slug, type: "load-failed", detail: String(response?.status()) }); continue; }
      await page.evaluate(() => document.fonts.ready);
      const issues = await page.evaluate(checkExpression());
      for (const issue of issues) allIssues.push({ width, slug, ...issue });

      if (width === 390 && slug === "thermage-vs-ulthera" && !exampleShot) {
        const target = await page.locator("[data-article-body] p, [data-article-body] [data-quick-answer]").filter({ hasText: "써마지를 시술" }).first();
        if (await target.count()) {
          exampleShot = "output/verify/thermage-390-example.png";
          await page.evaluate(() => document.querySelector("body")?.scrollIntoView());
          await target.scrollIntoViewIfNeeded();
          await target.screenshot({ path: exampleShot }).catch(() => { exampleShot = null; });
        }
      }
    }
    await page.close();
  }
  await browser.close();

  if (allIssues.length) {
    console.log(`FAIL - ${allIssues.length}건 발견`);
    for (const issue of allIssues) console.log(`  [${issue.width}px ${issue.slug}] ${issue.type}: ${issue.detail}`);
    process.exitCode = 1;
  } else {
    console.log(`PASS - ${widths.length}개 폭 × ${slugs.length}개 칼럼, 0건`);
  }
  if (exampleShot) console.log(`예시 캡처: ${exampleShot}`);
}

await main();
