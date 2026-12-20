import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";

const baseUrl = process.env.SHOTS_BASE_URL || "http://127.0.0.1:3000";
const columnsOnly = process.argv.includes("--columns-only");
const outputDir = columnsOnly ? "output/playwright/column-template" : "docs/compare/widths";
const reportPath = process.env.SHOTS_REPORT || (columnsOnly ? `${outputDir}/report.md` : "docs/compare/report-1-1.md");
const widths = columnsOnly ? [390, 1440] : [390, 1024, 1280, 1366, 1440, 1728, 1920];
const columnSlugs = ["xerf-vs-thermage", "ulthera-prime-shots", "ulthera-low-volume-face", "thermage-vs-ulthera", "lifting-cold-compress"];
const pages = columnsOnly ? columnSlugs.map((name) => ({ name, path: `/column/${name}` })) : [
  { name: "home", path: "/" },
  { name: "column-main", path: "/column" },
  { name: "column-detail", path: "/column/xerf-vs-thermage" },
  { name: "doctor", path: "/doctor/lee-ho" },
  { name: "column-category", path: "/column/category/lifting" },
  { name: "column-all", path: "/column/all" },
  { name: "not-found", path: "/seo-check-not-found" },
];

async function openBrowser() {
  try {
    return await chromium.launch({
      executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      headless: true,
    });
  } catch (chromeError) {
    try {
      return await chromium.launch({ headless: true });
    } catch (chromiumError) {
      throw new Error(`Installed Chrome: ${String(chromeError.message).split("\n")[0]}\nPlaywright Chromium: ${String(chromiumError.message).split("\n")[0]}`, { cause: chromiumError });
    }
  }
}

async function settle(page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  if (columnsOnly) await page.evaluate(async () => {
    // Load the entire article, including below-the-fold figures, before capturing.
    const images = [...document.images];
    images.forEach((image) => { image.loading = "eager"; });
    await Promise.allSettled(images.map((image) => image.decode()));
  });
}

function overflowExpression() {
  return `(() => {
    const root = document.documentElement;
    const overflow = root.scrollWidth > window.innerWidth;
    const offenders = Array.from(document.querySelectorAll('body *'))
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          element: element.tagName.toLowerCase() + (element.className && typeof element.className === 'string' ? '.' + element.className.trim().split(/\\s+/).join('.') : ''),
          left: Math.round(rect.left * 10) / 10,
          right: Math.round(rect.right * 10) / 10,
        };
      })
      .filter((item) => item.left < -0.5 || item.right > window.innerWidth + 0.5)
      .slice(0, 8);
    return { viewportWidth: window.innerWidth, scrollWidth: root.scrollWidth, overflow, offenders };
  })()`;
}

// Run the same assertions in the normal browser and the CLI fallback. These
// measure the actual DOM/CSS, not a mockup or the saved article data.
function checkColumnLayout() {
  const issues = [];
  const check = (condition, message) => { if (!condition) issues.push(message); };
  const near = (actual, expected, tolerance = 1) => Math.abs(actual - expected) <= tolerance;
  const rect = (element) => element.getBoundingClientRect();
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const style = (element) => getComputedStyle(element);
  const root = $("[data-column-detail-page][data-column-reader]");
  const body = $("[data-article-body]");
  const hero = $("[data-detail-hero]");
  const cover = $("[data-webzine-cover]");
  const h1 = $("h1");
  const viewport = document.documentElement.clientWidth;
  const mobile = window.innerWidth <= 760;
  const bodyWidth = Math.min(720, viewport - (mobile ? 40 : 64));
  if (!root || !body || !hero || !cover || !h1) return { issues: ["공통 상세 렌더러를 찾을 수 없음"] };

  check($$("h1").length === 1, "H1은 한 개여야 함");
  check(near(rect(hero).width, viewport) && near(rect(cover).width, viewport), "히어로 배경이 화면 전체 폭이 아님");
  check(hero.contains(h1) && rect(h1).top >= rect(cover).top && rect(h1).bottom <= rect(cover).bottom, "제목이 배경 이미지 영역 밖에 있음");
  check(near(rect(body).width, bodyWidth) && near(rect(body).left, (viewport - bodyWidth) / 2), "본문 폭·가운데 정렬 불일치");
  check($$("#summary > li", body).length <= 3, "핵심 요약이 세 개 초과");
  check(!$("[data-column-block='toc'] details[open]"), "목차가 기본 펼침 상태임");
  const sections = $$("[data-detail-reveal='section']", body);
  const orderedBlocks = [hero, $("#ans", body), $("#a30", body), $("[data-column-block='toc']"), ...sections, $("#qa"), $("[data-column-block='author']"), $("[data-column-block='related']")].filter(Boolean);
  check(orderedBlocks.every((block, index) => index === 0 || Boolean(orderedBlocks[index - 1].compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING)), "공통 블록 순서 불일치");
  const isVisible = (element) => {
    for (let node = element; node && node !== root.parentElement; node = node.parentElement) {
      const css = style(node);
      if (css.visibility !== "visible" || Number(css.opacity) < .99 || css.display === "none") return false;
    }
    return true;
  };
  check(isVisible(h1), "히어로 제목이 흐려지거나 숨겨짐");
  sections.forEach((section, index) => {
    const marker = $("[data-section-number]", section);
    const heading = $(":scope > h2", section);
    const label = section.id || `section-${index + 1}`;
    check(near(rect(section).width, bodyWidth) && near(rect(section).left, rect(body).left), `${label}: 섹션 본문 폭·정렬`);
    check(marker?.textContent.trim() === String(index + 1).padStart(2, "0"), `${label}: 섹션 번호 순서`);
    if (marker) check(style(marker).fontSize === "13px" && style(marker).color === "rgb(180, 85, 58)" && /montserrat/i.test(style(marker).fontFamily), `${label}: 번호 폰트·색`);
    check(heading && style(heading).fontSize === "28px" && style(heading).color === "rgb(42, 33, 28)" && /nanum.*myeongjo/i.test(style(heading).fontFamily), `${label}: 소제목 폰트·색`);
    check(isVisible(section) && heading && isVisible(heading), `${label}: 스크롤 전 숨겨짐`);
    for (const paragraph of $$(`:scope > p`, section)) {
      const css = style(paragraph);
      check(css.fontSize === "17px" && near(parseFloat(css.lineHeight), 32.3), `${label}: 본문 크기·줄간격`);
      if (paragraph.nextElementSibling) check(near(parseFloat(css.marginBottom), 22), `${label}: 문단 간격`);
      check(isVisible(paragraph), `${label}: 문단이 스크롤 전 숨겨짐`);
    }
    const next = sections[index + 1];
    if (next && (section.nextElementSibling === next || (section.parentElement.lastElementChild === section && section.parentElement.nextElementSibling === next))) {
      check(near(rect(next).top - rect(section).bottom, 96), `${label}: 다음 섹션과 96px 간격 불일치`);
    }
    check($$(".key", section).length <= 2, `${label}: 한 문장보다 많은 강조 (쉼표 분리 시 최대 두 줄)`);
  });
  for (const line of $$(".sl", body)) {
    const text = document.createRange();
    text.selectNodeContents(line);
    check(style(line).display === "block" && [...text.getClientRects()].every((r) => r.left >= rect(line).left - 2 && r.right <= rect(line).right + 2), "본문 문장 가로 넘침");
  }
  const figures = $$("figure", body);
  figures.forEach((figure, index) => {
    const expectedWidth = figure.dataset.figureSize === "small" ? bodyWidth / 2 : figure.dataset.figureSize === "wide" || figure.querySelector("svg") ? Math.min(1040, viewport - (mobile ? 40 : 64)) : bodyWidth;
    check(near(rect(figure).width, expectedWidth), `그림 ${index + 1}: 지정 폭 불일치`);
    check($('figcaption', figure)?.textContent.trim().startsWith(`그림 ${index + 1}.`), `그림 ${index + 1}: 캡션 번호`);
    check(isVisible(figure), `그림 ${index + 1}: 스크롤 전 숨겨짐`);
  });
  $$("table", body).forEach((table) => {
    check(near(rect(table).width, bodyWidth) && isVisible(table), "표 폭·표시 불일치");
    check($$("tr", table).every((row) => rect(row).height >= 51), "표 행 높이 52px 미만");
    check($$("tbody tr", table).every((row) => row.firstElementChild && Number(style(row.firstElementChild).fontWeight) >= 600), "표 첫 열 굵기 불일치");
    check($$("td, th", table).every((cell) => cell.textContent.trim()), "비어 있는 표 셀");
  });
  const author = $("[data-column-block='author']");
  const photo = author && $("[role='img']", author);
  const authorHeading = author && $("h2", author);
  check(photo && authorHeading && (rect(photo).right <= rect(authorHeading).left + 1 || rect(photo).bottom <= rect(authorHeading).top + 1), "작성자 사진과 제목 겹침");
  check($$("[data-article-body] img, [data-webzine-cover] img").every((image) => image.complete && image.naturalWidth > 0), "로드되지 않은 본문 또는 히어로 이미지");
  return { issues: [...new Set(issues)], bodyWidth: rect(body).width, sections: sections.length, figures: figures.length, tables: $$("table", body).length };
}

function measurementExpression() {
  return columnsOnly
    ? `({...${overflowExpression()}, ...(${checkColumnLayout.toString()})()})`
    : overflowExpression();
}

async function captureWithApi() {
  const browser = await openBrowser();
  const context = await browser.newContext({
    viewport: { width: widths[0], height: 900 },
    deviceScaleFactor: 1,
    locale: "ko-KR",
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const results = [];

  try {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      for (const target of pages) {
        const response = await page.goto(`${baseUrl}${target.path}`);
        if (columnsOnly && !response?.ok()) throw new Error(`${target.path}: HTTP ${response?.status()}`);
        await settle(page);
        const measurement = await page.evaluate(measurementExpression());
        if (columnsOnly && await page.locator("[data-column-slug]").getAttribute("data-column-slug").catch(() => null) !== target.name) throw new Error(`${target.path}: incorrect article`);
        await page.screenshot({ path: `${outputDir}/${width}/${target.name}.png`, fullPage: true });
        results.push({ width, page: target.name, ...measurement });
      }
    }
  } finally {
    await browser.close();
  }

  return results;
}

function parseCliResult(output) {
  const match = output.match(/### Result\s*\n([\s\S]*?)\n###/);
  if (!match) throw new Error(`Could not parse Playwright CLI result:\n${output}`);
  return JSON.parse(match[1]);
}

function captureWithCodexCli() {
  const wrapper = join(homedir(), ".codex/skills/playwright/scripts/playwright_cli.sh");
  const cli = (...args) => execFileSync("bash", [wrapper, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: process.env,
    maxBuffer: 20 * 1024 * 1024,
  });
  const results = [];

  try {
    try {
      cli("open", `${baseUrl}/`);
    } catch {
      cli("goto", `${baseUrl}/`);
    }

    const batchCode = `async (page) => {
      const widths = ${JSON.stringify(widths)};
      const targets = ${JSON.stringify(pages)};
      const results = [];
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        for (const target of targets) {
          const response = await page.goto(${JSON.stringify(baseUrl)} + target.path);
          if (${columnsOnly} && !response?.ok()) throw new Error(target.path + ': HTTP ' + response?.status());
          await page.waitForLoadState('networkidle');
          await page.evaluate(() => document.fonts.ready);
          if (${columnsOnly}) {
            await page.evaluate(async () => {
              const images = [...document.images];
              images.forEach(image => { image.loading = 'eager'; });
              await Promise.allSettled(images.map(image => image.decode()));
            });
            if (await page.locator('[data-column-slug]').getAttribute('data-column-slug').catch(() => null) !== target.name) throw new Error(target.path + ': incorrect article');
          }
          const measurement = await page.evaluate(${JSON.stringify(measurementExpression())});
          await page.screenshot({ path: ${JSON.stringify(outputDir)} + '/' + width + '/' + target.name + '.png', fullPage: true });
          results.push({ width, page: target.name, ...measurement });
        }
      }
      await page.evaluate((value) => { window.__gloryShotResults = value; }, results);
    }`;
    cli("run-code", batchCode);
    results.push(...parseCliResult(cli("eval", "window.__gloryShotResults")));
  } finally {}

  return results;
}

async function compareColumns() {
  const gap = 12;
  for (const width of widths) {
    const cellWidth = width === 390 ? 220 : 330;
    const labelHeight = 34;
    const thumbnails = await Promise.all(pages.map(async ({ name }) => {
      const { data, info } = await sharp(`${outputDir}/${width}/${name}.png`).resize({ width: cellWidth, height: 2400, fit: "inside" }).png().toBuffer({ resolveWithObject: true });
      return { data, info, name };
    }));
    const height = Math.max(...thumbnails.map(({ info }) => info.height)) + labelHeight;
    const sheetWidth = cellWidth * thumbnails.length + gap * (thumbnails.length - 1);
    const layers = thumbnails.flatMap(({ data, info, name }, index) => {
      const left = index * (cellWidth + gap);
      const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cellWidth}" height="${labelHeight}"><text x="${cellWidth / 2}" y="22" text-anchor="middle" fill="#2A211C" font-family="sans-serif" font-size="12">${name}</text></svg>`);
      return [{ input: label, left, top: 0 }, { input: data, left: left + Math.floor((cellWidth - info.width) / 2), top: labelHeight }];
    });
    await sharp({ create: { width: sheetWidth, height, channels: 3, background: "#F3F0EB" } }).composite(layers).png().toFile(`${outputDir}/comparison-${width}.png`);
  }
}

function columnReport(results) {
  const pass = results.length === widths.length * pages.length && results.every((item) => !item.overflow && item.issues?.length === 0);
  return `# 칼럼 공통 레이아웃 검증\n\n${pass ? "PASS" : "FAIL"} · 원본 페이지 ${results.length}개 캡처\n\n기준: docs/mockups/column/04-column-webzine.html. 이 보고서는 실제 브라우저에서 자동으로 검사한 결과이며 시각 비교는 아래 이미지와 함께 확인합니다.\n\n| 폭 | 칼럼 | 본문 폭 | 섹션/그림/표 | 결과 |\n|---:|---|---:|---|---|\n${results.map((item) => `| ${item.width} | [${item.page}](${item.width}/${item.page}.png) | ${item.bodyWidth ?? "—"} | ${item.sections ?? "—"}/${item.figures ?? "—"}/${item.tables ?? "—"} | ${[...(item.overflow ? ["페이지 가로 넘침"] : []), ...(item.issues ?? ["공통 검사 누락"])].join("<br>") || "PASS"} |`).join("\n")}\n\n- [PC 1440px 비교](comparison-1440.png)\n- [모바일 390px 비교](comparison-390.png)\n`;
}

function createReport(results) {
  const allPass = results.every((result) => !result.overflow);
  const rows = results.map((result) => {
    const status = result.overflow ? "FAIL" : "PASS";
    const details = result.offenders.length
      ? result.offenders.map((item) => `${item.element} (${item.left}~${item.right})`).join("<br>")
      : "-";
    return `| ${result.width} | ${result.page} | ${result.viewportWidth} | ${result.scrollWidth} | ${status} | ${details} |`;
  });

  return `# 작업 요청 #1-1 검증 보고서

## 결과

- 전체 가로 스크롤 검사: **${allPass ? "PASS" : "FAIL"}**
- 캡처: \`docs/compare/widths/{폭}/{home|column-main|column-detail|doctor|column-category|column-all|not-found}.png\`
- 판정식: \`document.documentElement.scrollWidth > window.innerWidth\`

## 폭별 자동 검사

| 폭 | 화면 | innerWidth | scrollWidth | 결과 | 화면 밖 요소 |
|---:|---|---:|---:|:---:|---|
${rows.join("\n")}

## B·C 수정 전/후

- B1 서명 폰트: 폰트 변수 클래스를 \`html\`에 적용하고 “이 호”에 Nanum Pen Script의 \`next/font\` 클래스를 직접 연결해 한글 글리프가 실제 서명체로 렌더링되게 했습니다.
- B2 칼럼 헤더: 칼럼 메인의 “칼럼 검색 / 홈페이지 →”를 “홈페이지 → / EN · 中 · 日”로 교체하고, 상세 헤더는 기존 문구를 유지했습니다.
- B3 시술 카드: 8번째 “[필러명]”을 원본 \`renderVals()\`의 “스페셜필러”로 교체했습니다.
- B4 최신 칼럼: 제목·카테고리·“핵심 답변 한 줄 미리보기” 문구를 Main.dc.html의 6개 카드 데이터와 일치시켰습니다.
- C1 상세 푸터: 의료법 고지 아래에 칼럼 메인과 같은 디자인·문구의 푸터를 추가했습니다.
- C2 히어로 자리표시: 중앙에서 제목과 겹치던 브랜딩 영상 문구를 오른쪽 아래 작은 글씨로 이동했습니다.
- C3 갤러리 제목: 경계에 걸치던 제목을 왼쪽으로 이동해 전체가 토프 배경 안에 놓이도록 했습니다.
`;
}

for (const width of widths) {
  await mkdir(`${outputDir}/${width}`, { recursive: true });
}

let results;
try {
  try {
    results = await captureWithApi();
  } catch (error) {
    // The focused capture needs the actual server and a functioning browser.
    // Do not mark it as passed or hide the real failure behind an old capture.
    if (columnsOnly) throw error;
    console.warn(`Playwright API browser launch failed; using the installed Codex Playwright CLI session. ${error.message}`);
    results = captureWithCodexCli();
  }
  if (columnsOnly) await compareColumns();
  await writeFile(reportPath, columnsOnly ? columnReport(results) : createReport(results), "utf8");
} catch (error) {
  if (columnsOnly) await writeFile(reportPath, `# 칼럼 공통 레이아웃 검증\n\nBLOCKED — 실제 서버/브라우저 캡처 미완료.\n\n\`npm run shots:columns\` 실행 환경을 확인한 후 다시 실행해 주세요.\n\n${String(error.message).split("\n").slice(0, 5).join("\n")}\n`, "utf8");
  throw error;
}

console.log(`Captured ${results.length} screenshots in ${outputDir}`);
console.log(`Wrote overflow report to ${reportPath}`);
if (columnsOnly && results.some((result) => result.overflow || result.issues?.length !== 0)) process.exitCode = 1;
