import "server-only";

import { columns } from "@/content/columns";
import type { ColumnRow } from "./adminColumnStore";
import type { Ga4Snapshot } from "./ga4";
import { ga4DateRanges, shiftDay, type Ga4Period } from "./ga4Periods";
import type { PopupRow } from "./popups";

const updatedAt = "2026-12-11T11:40:00.000Z";

export const previewColumns: ColumnRow[] = columns.slice(0, 5).map((data, index) => ({
  id: `00000000-0000-4000-8000-00000000000${index + 1}`,
  slug: data.slug,
  title: data.title,
  category_slug: data.categorySlug,
  status: index < 3 ? "published" : "draft",
  published_at: index < 3 ? data.publishedAt ?? updatedAt : null,
  updated_at: updatedAt,
  data,
}));

const previewPopups: PopupRow[] = [
  { title: "원장 칼럼 안내", image_pc: "/uploads/glory-column-xerf-hero.jpg", link_url: "/column" },
  { title: "리프팅 칼럼 안내", image_pc: "/uploads/columns/ulthera-prime-shots/hero.jpg", link_url: "/column/all" },
].map((item, index) => ({
  ...item,
  id: `preview-popup-${index + 1}`,
  alt_text: item.title,
  image_mobile: null,
  open_in_new_tab: false,
  starts_at: null,
  ends_at: null,
  enabled: true,
  sort_order: index + 1,
  updated_at: updatedAt,
}));

export const previewPopupSnapshot = { rows: previewPopups, now: Date.parse(updatedAt) };

export function previewGa4(period: Ga4Period): { status: "ok"; data: Ga4Snapshot } {
  const ranges = ga4DateRanges(period, new Date("2026-12-12T01:40:00Z"));
  const days = period === "today" ? 1 : period === "7d" ? 7 : 30;
  const scale = (value: number) => Math.max(1, Math.round(value * days / 7));
  const sources = { naver: scale(497), google: scale(343), ai: scale(77), direct: scale(252), social: scale(119), other: scale(42) };
  const week = [142, 176, 168, 190, 155, 201, 200];
  const prior = [128, 150, 139, 171, 140, 165, 164];
  const views = [302, 425, 363, 535, 327, 525, 463];
  const daily = (series: number[], first: string) => Array.from({ length: days }, (_, i) => ({
    date: shiftDay(first, i),
    visitors: series[(i + 7 - days % 7) % 7],
    views: views[(i + 7 - days % 7) % 7],
  }));
  return {
    status: "ok",
    data: {
      updatedAt: "2026-12-12T01:40:00.000Z",
      dateRange: ranges.current,
      current: { visitors: days === 1 ? 200 : scale(1232), views: days === 1 ? 463 : scale(2940), sessions: Object.values(sources).reduce((a, b) => a + b, 0), ai: sources.ai },
      previous: { visitors: days === 1 ? 201 : scale(1099), views: scale(2750), sessions: scale(1185), ai: scale(63) },
      sources,
      aiSources: { chatgpt: scale(41), perplexity: scale(22), other: sources.ai - scale(41) - scale(22) },
      daily: { current: daily(week, ranges.current.startDate), previous: daily(prior, ranges.previous.startDate) },
      columnViews: previewColumns.map(({ slug }, i) => ({ slug, views: scale([651, 553, 455, 357, 259][i]), aiSessions: i < 2 ? scale(6 - i) : 0 })),
    },
  };
}
