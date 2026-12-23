import type { Metadata } from "next";
import Link from "next/link";
import { readAdminColumns, requireAdminPage } from "@/lib/adminColumnStore";
import { previewGa4 } from "@/lib/adminPreviewData";
import { readSiteContent } from "@/lib/contentStore";
import { getGa4Report, isGa4Configured } from "@/lib/ga4";
import { ga4Periods } from "@/lib/ga4Periods";
import { aiGa4Sources } from "@/lib/ga4Sources";
import { getSiteSettings, readGeoProfile } from "@/lib/siteSettings";
import { AdminLink, PageHeader, SectionTitle, SegmentTabs } from "@/app/admin/ui";
import { Ga4Refresh } from "./Ga4Refresh";
import { SourceDonut, Sparkline, VisitorTrend } from "./DashboardCharts";
import styles from "./dashboard.module.css";

export const metadata: Metadata = { title: "대시보드" };
const number = new Intl.NumberFormat("ko-KR");
const percent = new Intl.NumberFormat("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const updateTime = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Seoul" });
const titles = { today: "오늘", "7d": "이번 주", "30d": "최근 30일" };

function Change({ current, previous, period }: { current: number; previous: number; period: keyof typeof titles }) {
  const delta = previous ? (current - previous) * 100 / previous : 0;
  const growth = current === previous ? "0.0%" : !previous ? "신규" : `${delta > 0 ? "▲" : "▼"} ${percent.format(Math.abs(delta))}%`;
  return <p className={styles.change}><b className={delta < 0 ? styles.down : delta > 0 || growth === "신규" ? styles.up : undefined}>{growth}</b><span>
    {period === "7d" ? "지난 7일" : "직전 기간"} 대비
  </span></p>;
}

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const [{ client }, params] = await Promise.all([requireAdminPage(), searchParams]);
  const period = ga4Periods.find(({ key }) => key === params.period)?.key ?? "7d";
  const [report, columns, questions, settings, content] = await Promise.all([
    client ? getGa4Report(period) : previewGa4(period),
    client && !isGa4Configured() ? [] : readAdminColumns(client).catch(() => null),
    client ? client.from("reader_questions").select("id", { count: "exact", head: true }).eq("status", "pending")
      : { count: 2, error: null },
    getSiteSettings(),
    readSiteContent(),
  ]);
  const { data, status } = report;
  const bySlug = new Map(columns?.map(column => [column.slug, column]));
  const top = data?.columnViews.flatMap(entry => {
    const column = bySlug.get(entry.slug);
    return column && entry.views > 0 ? [{ ...entry, id: column.id, title: column.title }] : [];
  }).slice(0, 5) ?? [];
  const credentials = readGeoProfile(content, settings.geo, true).credentials;
  const pending = questions.count ?? 0;
  const unavailable = status === "unconfigured" ? "GA4 연결 후 표시" : "집계 데이터를 불러오지 못했습니다.";

  return <div className={styles.page}>
    <PageHeader title={`${titles[period]} 방문 현황`} actions={
      <div className={styles.headerActions}>
        <SegmentTabs plain aria-label="방문 현황 기간">
          {ga4Periods.map(({ key, label }) => <Link href={key === "7d" ? "/admin" : `/admin?period=${key}`}
            prefetch={false} aria-current={key === period ? "page" : undefined} key={key}>{label}</Link>)}
        </SegmentTabs>
        <Ga4Refresh available={Boolean(client) && status !== "unconfigured"} updatedAt={data?.updatedAt}
          updateLabel={data ? updateTime.format(new Date(data.updatedAt)) : undefined} />
      </div>
    } />
    {status === "error" ? <p className={styles.warning} role="status">방문 통계를 불러오지 못했습니다{data ? " · 마지막으로 저장한 집계입니다." : "."}</p> : null}

    <section className={styles.metrics} aria-label="방문 집계">
      {([["visitors", "방문자"], ["views", "페이지 조회"], ["ai", "AI 검색 유입"]] as const).map(([key, title]) =>
        <div className={`${styles.metric} ${key === "ai" ? styles.ai : ""}`} key={key}>
          <div className={styles.metricMain}>
            <h2>{title}</h2>
            <div className={styles.valueRow}>
              <strong className={styles.value}>{data ? number.format(data.current[key]) : "—"}</strong>
              {key !== "ai" && data?.daily?.current.length ? <Sparkline values={data.daily.current.map(day => day[key])} /> : null}
            </div>
            {data ? <Change current={data.current[key]} previous={data.previous[key]} period={period} /> : <p className={styles.muted}>{unavailable}</p>}
          </div>
          {key === "ai" ? <dl className={styles.aiBreakdown}>
            {aiGa4Sources.map(([source, label]) => <div key={source}><dt>{label}</dt><dd>{data ? number.format(data.aiSources[source]) : "—"}</dd></div>)}
          </dl> : null}
        </div>)}
    </section>

    <div className={styles.lower}>
      <div className={styles.mainColumn}>
        <section aria-labelledby="visitor-trend">
          <SectionTitle id="visitor-trend">방문자 추이</SectionTitle>
          {data?.daily?.current.length ? <div className={styles.trendBox}><VisitorTrend {...data.daily} periodLabel={titles[period]} /></div>
            : <div className={styles.chartEmpty}><span>{unavailable}</span></div>}
        </section>
        <section aria-labelledby="top-columns">
          <div className={styles.sectionHead}><SectionTitle id="top-columns">많이 읽은 칼럼</SectionTitle><Link href="/admin/columns">전체 칼럼 →</Link></div>
          {top.length ? <ol className={styles.top}>
            {top.map((column, index) => <li key={column.id}>
              <span className={styles.rank}>{index + 1}</span>
              <div><Link href={`/admin/columns/${column.id}/edit`}>{column.title}</Link>
                {column.aiSessions ? <span className={styles.citationBadge}>AI 인용 유입</span> : null}
                <div className={styles.bar} aria-hidden="true"><i style={{ width: `${column.views / top[0].views * 100}%` }}/></div>
              </div>
              <span className={styles.views}>{number.format(column.views)} <small>조회</small></span>
            </li>)}
          </ol> : <p className={styles.emptyText}>{!columns ? "칼럼 제목을 불러오지 못했습니다." : data ? "이 기간에 읽은 칼럼이 없습니다." : unavailable}</p>}
        </section>
      </div>
      <div className={styles.sideColumn}>
        <section aria-labelledby="traffic-sources">
          <SectionTitle id="traffic-sources">어디서 들어왔나요</SectionTitle>
          {data ? <div className={styles.sourceBox}><SourceDonut sources={data.sources} total={data.current.sessions} /></div> : <p className={styles.emptyText}>{unavailable}</p>}
        </section>
        <section className={styles.todo} aria-label="이번 주 할 일">
          <span>이번 주 할 일</span>
          <h2>{questions.error ? "질문 집계를 불러오지 못했습니다" : pending > 0 ? `새 질문 ${number.format(pending)}개가 답변을 기다려요` : "새 칼럼을 써 볼까요?"}</h2>
          {pending > 0 ? <small>아직 답변하지 않은 질문을 모아 볼 수 있습니다.</small> : null}
          <AdminLink className={styles.todoLink} variant="primary" href={pending ? "/admin/questions" : "/admin/columns/new"}>{pending ? "질문 확인하기" : "새 칼럼 쓰기"}</AdminLink>
          {!credentials ? <Link className={styles.incomplete} href="/admin/settings?tab=geo#doctor-profile">원장 정보 미완성 →</Link> : null}
        </section>
        {!client ? <p className={styles.sample}>미리보기용 예시 수치입니다. GA4 연결 후 실제 값이 표시됩니다.</p> : null}
      </div>
    </div>
  </div>;
}
