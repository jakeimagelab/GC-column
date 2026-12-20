import assert from "node:assert/strict";
import test from "node:test";
import { classifyGa4Source } from "../lib/ga4Sources.ts";
import { ga4DateRanges } from "../lib/ga4Periods.ts";

test("GA4 session sources are classified into six buckets", () => {
  for (const source of ["naver", "m.naver.com", "search.naver.com", "blog.naver.com", "cafe.naver"]) {
    assert.equal(classifyGa4Source(source, "organic"), "naver", source);
  }
  assert.equal(classifyGa4Source("Google", "organic"), "google");
  for (const source of ["chatgpt.com", "chat.openai.com", "perplexity.ai", "Gemini.Google.Com", "copilot.microsoft.com", "claude.ai"]) {
    assert.equal(classifyGa4Source(source, "referral"), "ai", source);
  }
  assert.equal(classifyGa4Source("https://www.chatgpt.com", "(none)"), "ai");
  assert.equal(classifyGa4Source("(direct)", "(none)"), "direct");
  assert.equal(classifyGa4Source("(none)"), "direct");
  for (const source of ["instagram.com", "l.facebook.com", "kakao", "youtube.com", "threads.net", "t.co", "x.com"]) {
    assert.equal(classifyGa4Source(source, "referral"), "social", source);
  }
  assert.equal(classifyGa4Source("(other)", "(not set)"), "other");
  assert.equal(classifyGa4Source("example.com", "referral"), "other");
});

test("GA4 periods follow Seoul midnight and use an equally long previous range", () => {
  const now = new Date("2026-12-07T15:00:00Z");
  assert.deepEqual(ga4DateRanges("today", now), {
    current: { startDate: "2026-12-08", endDate: "2026-12-08" },
    previous: { startDate: "2026-12-07", endDate: "2026-12-07" },
  });
  assert.deepEqual(ga4DateRanges("7d", now), {
    current: { startDate: "2026-12-02", endDate: "2026-12-08" },
    previous: { startDate: "2026-11-25", endDate: "2026-12-01" },
  });
  assert.deepEqual(ga4DateRanges("30d", now), {
    current: { startDate: "2026-11-09", endDate: "2026-12-08" },
    previous: { startDate: "2026-10-10", endDate: "2026-11-08" },
  });
});
