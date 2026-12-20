import { SITE_URL } from "./site-url.mjs";
import { isProductionSiteHost } from "../lib/site-url.mjs";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const site = new URL(SITE_URL);
const key = process.env.INDEXNOW_KEY?.trim();
const urls = [...new Set(args.filter((arg) => !arg.startsWith("--")).map((value) => new URL(value, SITE_URL).href))];

if (!urls.length || urls.some((url) => new URL(url).origin !== site.origin)) {
  console.error("사이트와 같은 주소의 URL을 하나 이상 입력하세요. 예: npm run indexnow -- --dry-run /column/xerf-vs-thermage");
  process.exitCode = 1;
} else if (dryRun) {
  const exampleKey = "<INDEXNOW_KEY>";
  console.log(JSON.stringify({ host: site.host, key: exampleKey, keyLocation: `${SITE_URL}/${exampleKey}.txt`, urlList: urls }, null, 2));
} else if (!isProductionSiteHost(site.hostname) || !/^[a-zA-Z0-9-]{8,128}$/.test(key ?? "")) {
  console.log("IndexNow 요청을 건너뛰었습니다. 운영 도메인과 INDEXNOW_KEY를 확인하세요.");
} else {
  for (let start = 0; start < urls.length; start += 10000) {
    const urlList = urls.slice(start, start + 10000);
    const body = JSON.stringify({ host: site.host, key, keyLocation: `${SITE_URL}/${key}.txt`, urlList });
    const response = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body,
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.error(`IndexNow 전송 실패: HTTP ${response.status}`);
      process.exitCode = 1;
    } else console.log(`IndexNow 요청 접수: ${urlList.length}개 URL (HTTP ${response.status})`);
  }
}
