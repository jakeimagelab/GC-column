import type { Metadata } from "next";
import Link from "next/link";
import { AdminButton, AdminCard, AdminLink, AdminSelect, AdminTable, PageHeader, SegmentTabs, StatusBadge } from "@/app/admin/ui";
import { requireAdminPage } from "@/lib/adminColumnStore";
import { isAdminPreview } from "@/lib/adminPreview";
import { hasNaverSearchAdKeys } from "@/lib/geo-radar/naverSearchAd";
import { readGeoState } from "@/lib/geo-radar/store";
import { GEO_QUESTIONS_PATH } from "@/lib/geo-radar/types";
import { KeywordQuestionManager } from "./KeywordQuestionManager";
import styles from "./radar.module.css";

export const metadata: Metadata = { title: "GEO 레이더" };
export const maxDuration = 60;

const tools = ["병원 목록", "검수 대기함", "배점표 v1.0", "운영 현황 · 비용"];
const tabs = ["AI 추천 순위", "지도", "사이트 점수", "갭 · 전략 · 촬영 계획", "추이", "보고서"];
const metrics = [
  ["AI 추천 언급률", "8%", "지역 1위와 비교"],
  ["추천 순위", "5위", "5곳 중"],
  ["사이트 GEO 점수 v1.0", "점검 예정", "2차 작업"],
  ["가장 큰 갭", "의료진 정보 · FAQ", "예시 근거 기준"],
];
const sampleRanks = [
  { name: "A피부과", mentions: 41, topThree: 33, agreement: 3 },
  { name: "B의원", mentions: 30, topThree: 21, agreement: 3 },
  { name: "C피부과의원", mentions: 22, topThree: 12, agreement: 2 },
  { name: "D클리닉", mentions: 15, topThree: 8, agreement: 2 },
  { name: "글로리의원", mentions: 8, topThree: 0, agreement: 1 },
];

function RadarTabs({ questionManagement = false }: { questionManagement?: boolean }) {
  return <SegmentTabs aria-label="GEO 레이더 메뉴" className={styles.tabs}>
    <Link href="/admin/geo" aria-current={questionManagement ? undefined : "page"}>{tabs[0]}</Link>
    {tabs.slice(1).map((item) => <button key={item} type="button" disabled>{item}</button>)}
    <Link href={GEO_QUESTIONS_PATH} aria-current={questionManagement ? "page" : undefined}>질문 관리</Link>
  </SegmentTabs>;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const params = await searchParams;
  if (params.tab === "questions") {
    const { client } = await requireAdminPage();
    const state = await readGeoState(client);
    return <div className={styles.radar} data-admin-compact>
      <PageHeader eyebrow={<span className={styles.accent}>GEO 레이더</span>} title="질문 관리" actions={<AdminLink href="/admin/columns/new?start=format" variant="primary">칼럼 쓰기 →</AdminLink>} />
      <RadarTabs questionManagement />
      <KeywordQuestionManager {...state} naverAvailable={!isAdminPreview() && hasNaverSearchAdKeys()} />
    </div>;
  }
  return <div className={styles.radar} data-admin-compact>
    <PageHeader eyebrow={<span className={styles.accent}>측정 결과</span>} title="글로리의원 — 언주역 부근 1km"
      actions={<><StatusBadge status="draft">준비 중</StatusBadge><AdminButton disabled>+ 새 분석</AdminButton></>}>
      <p>예시 데이터 · ChatGPT · Claude · 12개 질문 × 3회 · API 기준 측정</p>
    </PageHeader>
    <aside className={styles.tools} aria-label="GEO 레이더 도구">
      <div><small>클라이언트</small><AdminButton className={styles.client} disabled>글로리의원</AdminButton></div>
      <div><small>도구</small>{tools.map((item) => <AdminButton key={item} variant="ghost" disabled>{item}</AdminButton>)}</div>
    </aside>
    <div className={styles.metrics}>
      {metrics.map(([label, value, note]) => <AdminCard className={styles.metric} key={label}>
        <span>{label}</span><strong>{value}</strong><small>{note}</small>
      </AdminCard>)}
    </div>
    <div className={styles.controls}>
      <RadarTabs />
      <div className={styles.filters}>
        <label>AI<AdminSelect disabled><option>전체 AI</option></AdminSelect></label>
        <label>질문 유형<AdminSelect disabled><option>전체 유형</option></AdminSelect></label>
      </div>
    </div>
    <div className={styles.results}>
      <AdminCard heading="AI가 추천한 병원">
        <AdminTable className={styles.table}>
          <thead><tr>{["순위", "병원", "언급률", "상위 3곳", "AI 일치"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{sampleRanks.map(({ name, mentions, topThree, agreement }, index) => <tr key={name} className={index === 4 ? styles.clinic : undefined}>
            <td>{index + 1}</td><th scope="row">{name}</th>
            <td><span className={styles.bar} aria-label={`${mentions}%`}><i style={{ width: `${mentions}%` }} /></span></td>
            <td>{topThree}%</td><td>{agreement}</td>
          </tr>)}</tbody>
        </AdminTable>
      </AdminCard>
      <AdminCard heading="추천 답변 근거">
        <p>측정 기능이 연결되면 병원별 답변과 출처를 확인할 수 있습니다.</p>
      </AdminCard>
    </div>
  </div>;
}
