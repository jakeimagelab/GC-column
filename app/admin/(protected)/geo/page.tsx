import { textConfig } from "@/lib/ai/text";
import type { Metadata } from "next";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AdminButton, AdminCard, AdminInput, AdminLabel, AdminLink, AdminSelect, AdminTable, PageHeader, SectionTitle, SegmentTabs, StatusBadge, adminButtonClass, adminStyles } from "@/app/admin/ui";
import { SubmitOnChangeSelect } from "@/app/admin/columnControls";
import { requireAdminPage } from "@/lib/adminColumnStore";
import { isAdminPreview } from "@/lib/adminPreview";
import { isGa4Configured, getGeoWeeklyTraffic } from "@/lib/ga4";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { clinicSourceStatuses } from "@/lib/geo-radar/clinics";
import { geoProviders, geoRegions, getGeoRegion, providerLabel, type GeoClinic, type GeoColumnLink, type GeoMention, type GeoPrompt, type GeoResponse, type RegionKey } from "@/lib/geo-radar/measureTypes";
import { geoErrorMessage, hasPendingClinicSync, readGeoClinics, readGeoColumnLinks, readGeoHistory, readOperations, readPendingReviews, readRadarBase, readRegionClinicIds, readResponseDetails, readRunMentions, readRunResponses, type RadarBase } from "@/lib/geo-radar/measurementStore";
import { clinicRankings, percent, questionGaps, seoulDay, shiftGeoDay, weekStart, weeklySeries } from "@/lib/geo-radar/metrics";
import { getGeoProviderStatuses } from "@/lib/geo-radar/providers";
import { hasNaverSearchAdKeys } from "@/lib/geo-radar/naverSearchAd";
import { readGeoState } from "@/lib/geo-radar/store";
import { KeywordQuestionManager } from "./KeywordQuestionManager";
import { BudgetSettings, ClinicRowActions, CollectClinics, RadarAutoRefresh, ReviewCard, StartMeasurement } from "./RadarControls";
import { RadarMap } from "./RadarMap";
import { CostOverview, formatDate, GapList, jobLabels, MonthlyReport, promptType, QuestionResults, QuestionTrends, RadarEmpty, RankingTable, RunProgress, runLabels, SummaryCards, TrendChart, typeLabel } from "./RadarViews";
import styles from "./radar.module.css";

export const metadata: Metadata = { title: "GEO 레이더" };
export const maxDuration = 180;

const resultTabs = [
  ["ranking", "AI 추천 순위"], ["map", "지도"], ["site", "사이트 점수"], ["gap", "갭 · 다음 칼럼"], ["trend", "추이"], ["report", "보고서"], ["questions", "질문 관리"],
] as const;
const toolTabs = [["clinics", "병원 목록"], ["review", "검수 대기함"], ["operations", "운영 현황 · 비용"]] as const;
type Tab = typeof resultTabs[number][0] | typeof toolTabs[number][0];
type Params = { tab?: string; region?: string; provider?: string; type?: string; root?: string; run?: string; view?: string; page?: string; search?: string; excluded?: string; weeks?: string; month?: string };

function url(params: Params, updates: Record<string, string | undefined> = {}) {
  const result = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params, ...updates })) if (value) result.set(key, value);
  return `/admin/geo?${result}`;
}
function tabUrl(region: RegionKey, tab: Tab) { return url({ region, tab }); }
function tabName(tab: Tab) { return [...resultTabs, ...toolTabs].find(([key]) => key === tab)?.[1] ?? "GEO 레이더"; }

function RadarTabs({ tab, region }: { tab: Tab; region: RegionKey }) {
  return <SegmentTabs aria-label="GEO 레이더 메뉴" className={styles.tabs}>{resultTabs.map(([key, label]) => <Link key={key} href={tabUrl(region, key)} aria-current={key === tab ? "page" : undefined}>{label}</Link>)}</SegmentTabs>;
}

function Pagination({ params, count, size }: { params: Params; count: number; size: number }) {
  const pages = Math.max(1, Math.ceil(count / size));
  const page = pageIndex(params.page, count, size);
  return pages > 1 ? <nav className={styles.pagination} aria-label="목록 페이지">
    {page > 0 ? <AdminLink href={url(params, { page: String(page) })}>이전</AdminLink> : <AdminButton disabled>이전</AdminButton>}
    <span>{page + 1} / {pages}</span>
    {page + 1 < pages ? <AdminLink href={url(params, { page: String(page + 2) })}>다음</AdminLink> : <AdminButton disabled>다음</AdminButton>}
  </nav> : null;
}
function pageIndex(value: string | undefined, count: number, size: number) {
  const number = Number(value ?? 1);
  return Math.min(Math.max(0, Math.ceil(count / size) - 1), Number.isSafeInteger(number) && number > 0 ? number - 1 : 0);
}

// AI connection banner (30-admin-ghost-07). Setup details stay in each name's tooltip.
function ProviderPanel({ statuses, cron }: { statuses: ReturnType<typeof getGeoProviderStatuses>; cron: boolean }) {
  const connected = statuses.some((item) => item.status === "ready");
  return <section className={styles.providerPanel} aria-labelledby="geo-providers">
    <div className={styles.providerHeading}>
      <h2 id="geo-providers">{connected ? "AI 연결 상태" : "AI를 연결하면 측정이 시작돼요"}</h2>
      <p>연결된 AI만 질문당 3회 측정합니다.</p>
      {!cron ? <small>CRON_SECRET을 연결하면 대기열 워커와 정기 측정이 동작합니다.</small> : null}
    </div>
    <ul className={styles.providerGrid}>{statuses.map((item) => <li key={item.key} className={styles.providerItem}
      title={item.status === "ready" ? item.model ?? undefined : `${item.status === "key_missing" ? item.keyEnv + " · " : ""}${item.modelEnv} 설정`}>
      <strong>{item.label}</strong>
      <span data-ready={item.status === "ready" || undefined}>{item.status === "ready" ? "연결됨" : item.status === "key_missing" ? "키 없음" : "모델 미설정"}</span>
    </li>)}</ul>
  </section>;
}

function Filters({ params, base, runId, simple = false, compact = false }: { params: Params; base: RadarBase; runId?: string; simple?: boolean; compact?: boolean }) {
  const types = [...new Set(base.prompts.map(promptType))].sort((a, b) => typeLabel(a).localeCompare(typeLabel(b), "ko"));
  const roots = base.prompts.filter((prompt) => !prompt.variant_id);
  const provider = geoProviders.some((item) => item.key === params.provider) ? params.provider : "";
  if (compact) return <form method="get" className={styles.compactFilters}>
    <input type="hidden" name="tab" value={params.tab ?? "ranking"} /><input type="hidden" name="region" value={params.region ?? "eonju"} />
    {params.view ? <input type="hidden" name="view" value={params.view} /> : null}
    {base.runs.length ? <SubmitOnChangeSelect className={adminStyles.input} name="run" aria-label="측정 실행" defaultValue={runId ?? ""}><option value="">최근 측정</option>{base.runs.map((run) => <option key={run.id} value={run.id}>{formatDate(run.created_at)} · {runLabels[run.status]}</option>)}</SubmitOnChangeSelect> : null}
    <SubmitOnChangeSelect className={adminStyles.input} name="provider" aria-label="AI" defaultValue={provider ?? ""}><option value="">전체 AI</option>{geoProviders.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</SubmitOnChangeSelect>
    <SubmitOnChangeSelect className={adminStyles.input} name="type" aria-label="질문 유형" defaultValue={types.includes(params.type ?? "") ? params.type : ""}><option value="">전체 유형</option>{types.map((type) => <option key={type} value={type}>{typeLabel(type)}</option>)}</SubmitOnChangeSelect>
    <SubmitOnChangeSelect className={adminStyles.input} name="root" aria-label="뿌리 질문" defaultValue={roots.some((root) => root.root_question_id === params.root) ? params.root : ""}><option value="">전체 뿌리 질문</option>{roots.map((root) => <option key={root.id} value={root.root_question_id ?? ""}>{root.question}</option>)}</SubmitOnChangeSelect>
    <button type="submit" className="srOnly">적용</button>
  </form>;
  return <form method="get" className={styles.filterForm}>
    <input type="hidden" name="tab" value={params.tab ?? "ranking"} /><input type="hidden" name="region" value={params.region ?? "eonju"} />
    {params.view ? <input type="hidden" name="view" value={params.view} /> : null}
    {params.weeks ? <input type="hidden" name="weeks" value={params.weeks} /> : null}
    {params.month ? <input type="hidden" name="month" value={params.month} /> : null}
    {!simple ? <AdminLabel>측정 실행<AdminSelect name="run" defaultValue={runId ?? ""}><option value="">최근 측정</option>{base.runs.map((run) => <option key={run.id} value={run.id}>{formatDate(run.created_at)} · {runLabels[run.status]}</option>)}</AdminSelect></AdminLabel> : null}
    <AdminLabel>AI<AdminSelect name="provider" defaultValue={provider ?? ""}><option value="">전체 AI</option>{geoProviders.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</AdminSelect></AdminLabel>
    {!simple ? <><AdminLabel>질문 유형<AdminSelect name="type" defaultValue={types.includes(params.type ?? "") ? params.type : ""}><option value="">전체 유형</option>{types.map((type) => <option key={type} value={type}>{typeLabel(type)}</option>)}</AdminSelect></AdminLabel>
      <AdminLabel>뿌리 질문<AdminSelect name="root" defaultValue={roots.some((root) => root.root_question_id === params.root) ? params.root : ""}><option value="">전체 뿌리 질문</option>{roots.map((root) => <option key={root.id} value={root.root_question_id ?? ""}>{root.question}</option>)}</AdminSelect></AdminLabel></> : null}
    <AdminButton type="submit">적용</AdminButton>
  </form>;
}

function filteredResults(prompts: GeoPrompt[], responses: GeoResponse[], params: Params) {
  const selected = prompts.filter((prompt) => (!params.type || promptType(prompt) === params.type) && (!params.root || prompt.root_question_id === params.root));
  const ids = new Set(selected.map((prompt) => prompt.id));
  return { prompts: selected, responses: responses.filter((response) => (!params.provider || response.provider === params.provider) && ((!params.type && !params.root) || ids.has(response.prompt_id))) };
}

function ClinicTable({ clinics, rates, editable }: { clinics: GeoClinic[]; rates?: Map<string, number | null>; editable: boolean }) {
  return <AdminTable className={styles.clinicTable}>
    <thead><tr><th>병원</th><th>주소 · 연락처</th>{rates ? <th>언급률</th> : <th>출처</th>}{editable ? <th>관리</th> : null}</tr></thead>
    <tbody>{clinics.map((clinic) => <tr key={clinic.id} className={clinic.is_glory ? styles.clinic : undefined}>
      <th scope="row">{clinic.canonical_name}{clinic.is_glory ? <small className={styles.ownLabel}>우리 병원 · 언주역</small> : null}{clinic.excluded ? <StatusBadge status="off">제외</StatusBadge> : null}{clinic.aliases.length ? <small className={styles.ownLabel}>별칭 {clinic.aliases.join(" · ")}</small> : null}</th>
      <td>{clinic.address}{clinic.phone ? <small className={styles.ownLabel}>{clinic.phone}</small> : null}{clinic.website ? <small className={styles.ownLabel}><a href={clinic.website} target="_blank" rel="noopener noreferrer">출처 링크 ↗</a></small> : null}</td>
      {rates ? <td>{percent(rates.get(clinic.id) ?? null)}</td> : <td>{{ hira: "심평원", kakao: "카카오", manual: "수동", merged: "병합" }[clinic.source]}</td>}
      {editable ? <td><ClinicRowActions clinic={clinic} /></td> : null}
    </tr>)}</tbody>
  </AdminTable>;
}

async function RadarContent({ tab, region, params, base, db, cron }: { tab: Tab; region: ReturnType<typeof getGeoRegion>; params: Params; base: RadarBase; db: SupabaseClient | null; cron: boolean }) {
  const ready = base.status === "ready" && db !== null;
  const chosenRun = base.runs.find((run) => run.id === params.run) ?? (tab === "gap" ? base.runs.find((run) => run.status === "completed" || run.status === "partial") : base.runs[0]);
  const connected = clinicSourceStatuses();

  if (tab === "site") return <AdminCard heading="사이트 GEO 점수"><RadarEmpty title="점검 준비 중">사이트 증거 배점과 점수 측정은 후속 단계에서 연결됩니다.</RadarEmpty></AdminCard>;
  if (tab === "clinics") {
    const [all, ids, syncing] = ready ? await Promise.all([readGeoClinics(db!), readRegionClinicIds(db!, region.key), hasPendingClinicSync(db!, region.key)]) : [[], [], false] as const;
    const scope = new Set(ids);
    const filtered = all.filter((clinic) => scope.has(clinic.id) && (params.excluded !== "only" || clinic.excluded)
      && (!params.search || `${clinic.canonical_name} ${clinic.address} ${clinic.aliases.join(" ")}`.toLowerCase().includes(params.search.trim().toLowerCase())))
      .sort((a, b) => Number(b.is_glory) - Number(a.is_glory) || a.canonical_name.localeCompare(b.canonical_name, "ko"));
    const page = pageIndex(params.page, filtered.length, 25);
    const collectReason = !ready ? "DB 설정 후 사용 가능" : !connected.hira && !connected.kakao ? "심평원 · 카카오 키 없음" : !cron ? "CRON_SECRET 연결 필요" : syncing ? "수집 진행 중" : undefined;
    return <AdminCard heading={`${region.label} 병원 목록`} className={styles.dataCard}>
      <RadarAutoRefresh enabled={syncing} />
      <div className={styles.sourceStatus}><StatusBadge status={connected.hira ? "live" : "off"}>심평원 {connected.hira ? "연결됨" : "키 없음"}</StatusBadge><StatusBadge status={connected.kakao ? "live" : "off"}>카카오 로컬 {connected.kakao ? "연결됨" : "키 없음"}</StatusBadge><CollectClinics region={region.key} disabled={Boolean(collectReason)} reason={collectReason} /></div>
      {!connected.hira || !connected.kakao ? <p className={styles.dataNote}>DATA_GO_KR_SERVICE_KEY (심평원 병원정보서비스) · KAKAO_REST_API_KEY (카카오 로컬)를 연결하면 수집할 수 있습니다.</p> : null}
      <form method="get" className={styles.filterForm}><input type="hidden" name="tab" value="clinics" /><input type="hidden" name="region" value={region.key} />
        <AdminLabel>병원 검색<AdminInput name="search" defaultValue={params.search ?? ""} placeholder="병원명 · 주소 · 별칭" /></AdminLabel>
        <AdminLabel>상태<AdminSelect name="excluded" defaultValue={params.excluded ?? ""}><option value="">전체</option><option value="only">제외된 병원</option></AdminSelect></AdminLabel><AdminButton type="submit">검색</AdminButton>
      </form>
      {filtered.length ? <ClinicTable clinics={filtered.slice(page * 25, page * 25 + 25)} editable /> : <RadarEmpty title={all.length ? "검색 결과 없음" : "수집 전"}>병원 정보를 가져오면 여기에 표시됩니다.</RadarEmpty>}
      <Pagination params={params} count={filtered.length} size={25} /><p className={styles.dataNote}>총 {filtered.length.toLocaleString("ko-KR")}곳 · 출처 건강보험심사평가원 병원정보서비스, 카카오 로컬</p>
    </AdminCard>;
  }

  if (tab === "review") {
    const [reviews, clinics] = ready ? await Promise.all([readPendingReviews(db!, region.key), readGeoClinics(db!)]) : [[], []] as const;
    const page = pageIndex(params.page, reviews.length, 12);
    const choices = clinics.filter((clinic) => !clinic.excluded).map(({ id, canonical_name, address, is_glory }) => ({ id, canonical_name, address, is_glory }));
    return <AdminCard heading="검수 대기함" className={styles.dataCard} actions={<span className={styles.dataNote}>{reviews.length}건</span>}>
      {reviews.length ? <div className={styles.reviewList}>{reviews.slice(page * 12, page * 12 + 12).map((review) => <ReviewCard key={review.reviewId} review={review} clinics={choices} />)}</div> : <RadarEmpty title="검수 대기 없음">측정 중 자동 매칭이 어려운 병원명이 여기에 등록됩니다.</RadarEmpty>}
      <Pagination params={params} count={reviews.length} size={12} />
    </AdminCard>;
  }

  if (tab === "operations") {
    const operations = ready ? await readOperations(db!, region.key) : null;
    return <>
      {base.budget ? <><CostOverview budget={base.budget} costs={operations?.costs ?? []} /><AdminCard heading="예산 · 정기 측정" className={styles.dataCard}><BudgetSettings budget={base.budget} schedule={base.schedule} /><p className={styles.dataNote}>워커 5분마다 · 매주 월요일 오전 6시(KST) 측정 · 원문 180일 보관. 단가는 geo_settings의 pricing에서 모델에 맞춰 설정할 수 있습니다.</p></AdminCard></> : <AdminCard heading="운영 현황 · 비용"><RadarEmpty>측정 DB 연결 후 예산과 비용 장부가 표시됩니다.</RadarEmpty></AdminCard>}
      <AdminCard heading="작업 대기열" className={styles.dataCard}>
        {operations ? <><RadarAutoRefresh enabled={operations.queue.some((item) => ["queued", "retry", "running"].includes(item.status) && item.count > 0)} /><div className={styles.queueCounts}>{operations.queue.map((item) => <span key={item.status}>{jobLabels[item.status]} <strong>{item.count}</strong></span>)}</div>
          {operations.jobs.length ? <AdminTable><thead><tr><th>작업</th><th>상태</th><th>시도</th><th>다음 실행</th><th>상세</th></tr></thead><tbody>{operations.jobs.map((job) => <tr key={job.id}><td>{{ ai_query: "AI 검색", clinic_sync: "병원 수집", extract: "병원 추출", score: "결과 집계" }[job.kind]}{job.provider ? ` · ${providerLabel(job.provider)}` : ""}</td><td>{jobLabels[job.status]}</td><td>{job.attempts}</td><td>{["queued","retry"].includes(job.status) ? formatDate(job.next_run_at) : "—"}</td><td>{job.error ?? "—"}</td></tr>)}</tbody></AdminTable> : <RadarEmpty title="등록된 작업 없음" />}
          <p className={styles.dataNote}>최근 100개 작업 · 실패 후 1·5·30분마다 최대 3회 재시도</p>
        </> : <RadarEmpty>측정이나 수집을 시작하면 대기열이 표시됩니다.</RadarEmpty>}
      </AdminCard>
    </>;
  }

  if (tab === "trend" || tab === "report") {
    const [history, links]: [GeoResponse[], GeoColumnLink[]] = ready ? await Promise.all([readGeoHistory(db!, region.key), readGeoColumnLinks(db!)]) : [[], []];
    const filtered = filteredResults(base.prompts, history, { provider: params.provider }).responses;
    const today = seoulDay(new Date());
    if (tab === "report") {
      const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month ?? "") ? params.month! : today.slice(0, 7);
      return <><form method="get" className={styles.filterForm}><input type="hidden" name="tab" value="report" /><input type="hidden" name="region" value={region.key} /><AdminLabel>보고 월<AdminInput name="month" type="month" defaultValue={month} /></AdminLabel><AdminLabel>AI<AdminSelect name="provider" defaultValue={params.provider ?? ""}><option value="">전체 AI</option>{geoProviders.map((item) => <option value={item.key} key={item.key}>{item.label}</option>)}</AdminSelect></AdminLabel><AdminButton type="submit">조회</AdminButton></form>
        <MonthlyReport month={month} prompts={base.prompts} responses={filtered} region={region.label} /></>;
    }
    const weeks = ["12", "26", "52"].includes(params.weeks ?? "") ? Number(params.weeks) : 12;
    const first = shiftGeoDay(weekStart(today), -(weeks - 1) * 7);
    const traffic = ready && isGa4Configured() ? await getGeoWeeklyTraffic(first, today) : { status: "unconfigured" as const, weeks: [] };
    return <><form method="get" className={styles.filterForm}><input type="hidden" name="tab" value="trend" /><input type="hidden" name="region" value={region.key} />
      <AdminLabel>AI<AdminSelect name="provider" defaultValue={params.provider ?? ""}><option value="">전체 AI</option>{geoProviders.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</AdminSelect></AdminLabel>
      <AdminLabel>기간<AdminSelect name="weeks" defaultValue={String(weeks)}>{[12,26,52].map((count) => <option key={count} value={count}>최근 {count}주</option>)}</AdminSelect></AdminLabel><AdminButton type="submit">적용</AdminButton></form>
      <TrendChart series={weeklySeries(filtered, first, today, traffic.weeks)} links={links} trafficStatus={traffic.status} /><QuestionTrends links={links} prompts={base.prompts} responses={filtered} /></>;
  }

  const responses = ready && chosenRun ? await readRunResponses(db!, chosenRun.id) : [];
  const filtered = filteredResults(base.prompts, responses, params);
  const gaps = questionGaps(filtered.prompts, filtered.responses);
  if (tab === "gap") return <><Filters params={params} base={base} runId={chosenRun?.id} /><GapList gaps={gaps} total={filtered.responses.length} /></>;

  const [clinics, mentions, ids]: [GeoClinic[], GeoMention[], string[]] = ready ? await Promise.all([readGeoClinics(db!), chosenRun ? readRunMentions(db!, chosenRun.id) : Promise.resolve([]), readRegionClinicIds(db!, region.key)]) : [[], [], []];
  const ranks = clinicRankings(filtered.responses, mentions, clinics);
  const rates = new Map(ranks.map((row) => [row.clinic.id, row.mentionRate]));
  if (tab === "map") {
    const scope = new Set(ids);
    const visible = clinics.filter((clinic) => scope.has(clinic.id) && !clinic.excluded).sort((a,b) => Number(b.is_glory) - Number(a.is_glory) || (rates.get(b.id) ?? 0) - (rates.get(a.id) ?? 0) || a.canonical_name.localeCompare(b.canonical_name,"ko"));
    const pins = visible.flatMap((clinic) => clinic.latitude !== null && clinic.longitude !== null ? [{ id: clinic.id, name: clinic.canonical_name, address: clinic.address, lat: clinic.latitude, lng: clinic.longitude, rate: rates.get(clinic.id) ?? (filtered.responses.length ? 0 : null), glory: clinic.is_glory }] : []);
    const page = pageIndex(params.page, visible.length, 20);
    const ownClinic = visible.find((clinic) => clinic.is_glory);
    const ownLocation = ownClinic && !pins.some((pin) => pin.glory) ? { id: ownClinic.id, name: ownClinic.canonical_name, address: ownClinic.address, rate: rates.get(ownClinic.id) ?? null, glory: true } : undefined;
    const listRates = new Map(visible.map((clinic) => [clinic.id, rates.get(clinic.id) ?? (filtered.responses.length ? 0 : null)]));
    return <><Filters params={params} base={base} runId={chosenRun?.id} /><AdminCard heading="지역 병원 AI 언급 지도" className={styles.dataCard}><RadarMap apiKey={process.env.NEXT_PUBLIC_KAKAO_MAP_KEY?.trim() ?? ""} region={region} pins={pins} ownLocation={ownLocation} />{visible.length > pins.length ? <p className={styles.dataNote}>수집 좌표가 없는 {visible.length - pins.length}곳도 아래 목록에서 확인할 수 있습니다.</p> : null}</AdminCard>
      <AdminCard heading="지역 병원 목록" className={styles.dataCard} actions={<AdminLink href={tabUrl(region.key,"clinics")}>목록 관리 →</AdminLink>}>{visible.length ? <ClinicTable clinics={visible.slice(page * 20,page * 20 + 20)} rates={listRates} editable={false} /> : <RadarEmpty title="수집 전">병원 목록 도구에서 지역 병원 정보를 수집해 주세요.</RadarEmpty>}<Pagination params={params} count={visible.length} size={20} /></AdminCard></>;
  }

  const questionMode = params.view === "questions";
  const questionPrompts = filtered.prompts.filter((prompt) => prompt.status === "active" || filtered.responses.some((response) => response.prompt_id === prompt.id)).sort((a,b) => b.search_volume - a.search_volume || a.question.localeCompare(b.question,"ko"));
  const page = pageIndex(params.page, questionPrompts.length, 8);
  const shown = questionPrompts.slice(page * 8,page * 8 + 8);
  const allowedIds = new Set(filtered.responses.map((response) => response.id));
  const details = questionMode && ready && chosenRun ? (await readResponseDetails(db!,chosenRun.id,shown.map((prompt) => prompt.id))).filter((response) => allowedIds.has(response.id)) : [];
  return <>
    <SummaryCards responses={filtered.responses} mentions={mentions} clinics={clinics} prompts={filtered.prompts} />
    {chosenRun ? <RunProgress run={chosenRun} /> : null}
    <div className={styles.resultHead}>
      <SectionTitle>{questionMode ? "질문별 결과" : "AI가 언급한 병원"}</SectionTitle>
      <Filters params={params} base={base} runId={chosenRun?.id} compact />
    </div>
    <SegmentTabs plain aria-label="측정 결과 보기" className={styles.viewTabs}><Link href={url(params,{ view: undefined,page:undefined })} aria-current={!questionMode ? "page" : undefined}>병원별 보기</Link><Link href={url(params,{ view:"questions",page:undefined })} aria-current={questionMode ? "page" : undefined}>질문별 보기</Link></SegmentTabs>
    {questionMode ? <><QuestionResults prompts={shown} responses={filtered.responses} details={details} mentions={mentions} clinics={clinics} /><Pagination params={params} count={questionPrompts.length} size={8} /></> : <RankingTable rows={ranks} measured={filtered.responses.length > 0} />}
  </>;
}

export default async function Page({ searchParams }: { searchParams: Promise<Params> }) {
  const [{ client }, input] = await Promise.all([requireAdminPage(), searchParams]);
  const tab = [...resultTabs,...toolTabs].find(([key]) => key === input.tab)?.[0] ?? "ranking";
  const region = getGeoRegion(input.region);
  const params = { ...input, region: region.key, tab, provider: geoProviders.some((provider) => provider.key === input.provider) ? input.provider : undefined };
  if (tab === "questions") {
    const state = await readGeoState(client);
    return <div className={styles.radar}>
      <PageHeader title="질문 관리" actions={<AdminLink href="/admin/columns/new?start=format" variant="primary">칼럼 쓰기 →</AdminLink>}><p>승인한 뿌리 질문과 베리에이션을 측정에 사용합니다.</p></PageHeader>
      <RadarTabs tab={tab} region={region.key} />
      <KeywordQuestionManager {...state} naverAvailable={!isAdminPreview() && hasNaverSearchAdKeys()} textAiAvailable={Boolean(textConfig("fast").key)} />
    </div>;
  }
  let db: SupabaseClient | null = null;
  if (client) { try { db = createSupabaseAdminClient(); } catch { /* Explicit connection state below. */ } }
  const base = await readRadarBase(db, region.key);
  if (client && !db) base.status = "unavailable";
  const providers = getGeoProviderStatuses();
  const cron = Boolean(process.env.CRON_SECRET?.trim());
  const active = base.prompts.filter((prompt) => prompt.status === "active").length;
  const connected = providers.filter((item) => item.status === "ready").length;
  const running = base.runs.some((run) => run.status === "queued" || run.status === "running");
  const exhausted = base.budget !== null && base.budget.spent >= base.budget.limit;
  const reason = base.status !== "ready" ? "DB 설정 후 사용 가능" : !connected ? "AI 키 또는 모델 미설정" : !cron ? "CRON_SECRET 연결 필요" : !active ? "질문 관리에서 질문 승인 필요" : exhausted ? "월 예산 소진" : running ? "측정 진행 중" : undefined;
  let content;
  try { content = await RadarContent({ tab, region, params, base, db, cron }); }
  catch (error) { content = <AdminCard><RadarEmpty title="데이터 연결 확인">{geoErrorMessage(error)}</RadarEmpty></AdminCard>; }
  return <div className={styles.radar}>
    <PageHeader title={`글로리의원 — ${region.label}`} actions={<>
      <form method="get" className={styles.regionForm}>
        <input type="hidden" name="tab" value={tab} />
        <SubmitOnChangeSelect className={adminStyles.input} name="region" aria-label="지역 범위" defaultValue={region.key}>{geoRegions.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</SubmitOnChangeSelect>
        <button type="submit" className="srOnly">선택</button>
      </form>
      <details className={styles.toolMenu}>
        <summary className={adminButtonClass("secondary")}>도구 ▾</summary>
        <div className={adminStyles.menu}>{toolTabs.map(([key,label]) => <Link aria-current={tab===key?"page":undefined} href={tabUrl(region.key,key)} key={key}>{label}</Link>)}</div>
      </details>
      <StartMeasurement region={region.key} disabled={Boolean(reason)} reason={reason} />
    </>}>
      <p>{tabName(tab)} · 승인 질문 {active.toLocaleString("ko-KR")}개 · 연결 AI {connected}개 · 새 측정 {active * connected * 3}회 예정</p>
    </PageHeader>
    <RadarAutoRefresh enabled={running} />
    <ProviderPanel statuses={providers} cron={cron} />
    {base.status === "migration" ? <p className={styles.keywordWarning} role="status">Supabase에 0012_geo_radar_measure.sql을 적용하면 실제 측정·병원 목록·추이가 연결됩니다. (0011_geo_keywords.sql 적용 후 실행)</p> : null}
    {base.status === "preview" ? <p className={styles.keywordHint}>관리자 미리보기 · 측정 DB 연결 전입니다.</p> : null}
    {base.status === "unavailable" ? <p className={styles.keywordWarning} role="alert">측정 DB 연결을 확인해 주세요.</p> : null}
    {exhausted ? <p className={styles.keywordWarning} role="status">월 예산 100%에 도달했습니다. 신규 측정은 운영 현황에서 예산을 확인한 후 가능합니다.</p> : base.budget && base.budget.limit > 0 && base.budget.spent / base.budget.limit >= base.budget.warning_ratio ? <p className={styles.keywordWarning}>월 예산 80% 이상 사용 · 운영 현황에서 남은 비용을 확인해 주세요.</p> : null}
    <RadarTabs tab={tab} region={region.key} />
    {content}
  </div>;
}
