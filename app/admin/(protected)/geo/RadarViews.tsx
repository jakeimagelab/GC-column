import Link from "next/link";
import { AdminCard, AdminLink, AdminTable, StatusBadge } from "@/app/admin/ui";
import { allowedQuestion } from "@/lib/geo-radar/keywordClassify";
import { providerLabel, geoProviders, type GeoBudget, type GeoClinic, type GeoColumnLink, type GeoMention, type GeoPrompt, type GeoResponse, type GeoResponseDetail, type GeoRun } from "@/lib/geo-radar/measureTypes";
import { clinicRankings, gloryRates, monthlyReport, percent, publishedQuestionChanges, questionGaps, shiftGeoDay, weekStart, weeklySeries } from "@/lib/geo-radar/metrics";
import { keywordModifierLabels } from "@/lib/geo-radar/types";
import type { CostRow } from "@/lib/geo-radar/measurementStore";
import { PrintReport } from "./RadarControls";
import styles from "./radar.module.css";

export const runLabels = { queued: "대기", running: "측정 중", completed: "완료", partial: "일부 실패", failed: "실패" } as const;
export const jobLabels = { queued: "대기", running: "실행 중", retry: "재시도 대기", completed: "완료", failed: "실패" } as const;
const dateFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" });
export const formatDate = (date: string) => dateFormat.format(new Date(date));
export const formatUsd = (value: number, digits = 2) => `$${Number(value).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
export function promptType(prompt: GeoPrompt) { return prompt.intent || prompt.modifier || "기본"; }
export function typeLabel(value: string) { return keywordModifierLabels[value as keyof typeof keywordModifierLabels] ?? value; }
export const writeHref = (prompt: GeoPrompt) => `/admin/columns/new?start=format&geo=${encodeURIComponent(prompt.id)}`;

export function RadarEmpty({ title = "측정 전", children }: { title?: string; children?: React.ReactNode }) {
  return <div className={styles.emptyState}><strong>{title}</strong>{children ? <p>{children}</p> : null}</div>;
}

export function RunProgress({ run }: { run: GeoRun }) {
  const finished = run.completed_count + run.failed_count;
  return <AdminCard className={styles.runProgress}>
    <div><strong>{runLabels[run.status]}</strong><span>{formatDate(run.created_at)} · 질문 {run.question_count}개 × AI {run.providers.length}개 × 3회</span></div>
    <div><progress aria-label="측정 진행률" max={Math.max(run.request_count, 1)} value={finished} /><small>{run.completed_count}/{run.request_count} 답변 분석 완료{run.failed_count ? ` · 실패 ${run.failed_count}건` : ""}</small></div>
  </AdminCard>;
}

export function SummaryCards({ responses, mentions, clinics, prompts }: { responses: GeoResponse[]; mentions: GeoMention[]; clinics: GeoClinic[]; prompts: GeoPrompt[] }) {
  const rates = gloryRates(responses);
  const glory = clinicRankings(responses, mentions, clinics).find((row) => row.clinic.is_glory);
  const gap = questionGaps(prompts, responses)[0];
  const items = [
    ["AI 추천 언급률", percent(rates.mentionRate), rates.verified ? `글로리 ${rates.visible}/${rates.verified}회${rates.pending ? ` · 검수 중 ${rates.pending}회` : ""}` : "측정 전"],
    ["추천 순위", glory?.rank ? `${glory.rank}위` : "—", rates.total ? `AI ${glory?.aiAgreement ?? 0}개에서 등장` : "측정 전"],
    ["gloryclinic.kr 인용률", percent(rates.citationRate), rates.total ? `${rates.total}개 확인 답변` : "측정 전"],
    ["가장 큰 갭", gap?.prompt.question ?? "—", gap ? `미노출 ${gap.misses}회 · 월 ${gap.prompt.search_volume.toLocaleString("ko-KR")}회` : rates.verified ? "미노출 질문 없음" : "측정 전"],
  ];
  return <div className={styles.metrics}>{items.map(([label, value, note]) => <div className={styles.metric} key={label}><span>{label}</span><strong data-text={label === "가장 큰 갭" && value !== "—" ? "" : undefined}>{value}</strong><small>{note}</small></div>)}</div>;
}

export function RankingTable({ rows, measured }: { rows: ReturnType<typeof clinicRankings>; measured: boolean }) {
  return <section className={styles.dataSection} aria-label="AI가 언급한 병원">
    {measured ? <AdminTable className={styles.table}>
      <thead><tr>{["순위", "병원", "언급률", "상위 3위", "AI 일치 수"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{rows.map(({ clinic, rank, mentionRate, topThreeRate, aiAgreement }) => <tr key={clinic.id} className={clinic.is_glory ? styles.clinic : undefined}>
        <td>{rank ?? "—"}</td><th scope="row">{clinic.canonical_name}{clinic.is_glory ? <small className={styles.ownLabel}>우리 병원 · 언주역</small> : null}</th>
        <td><span className={styles.rateCell}>{percent(mentionRate)}<span className={styles.bar}><i style={{ width: `${(mentionRate ?? 0) * 100}%` }} /></span></span></td><td>{percent(topThreeRate)}</td><td>{aiAgreement}개</td>
      </tr>)}</tbody>
    </AdminTable> : <RadarEmpty title="아직 측정한 결과가 없습니다">측정 결과가 저장되면 병원별 언급률과 순위가 표시됩니다.</RadarEmpty>}
    {measured ? <p className={styles.dataNote}>답변 안의 병원 등장 순서와 실제 언급을 집계합니다. 검수 대기 중인 글로리 후보는 확인 후 언급률에 반영됩니다.</p> : null}
  </section>;
}

export function QuestionResults({ prompts, responses, details, mentions, clinics }: { prompts: GeoPrompt[]; responses: GeoResponse[]; details: GeoResponseDetail[]; mentions: GeoMention[]; clinics: GeoClinic[] }) {
  const clinicNames = new Map(clinics.map((clinic) => [clinic.id, clinic.canonical_name]));
  return <AdminCard heading="질문별 답변과 출처" className={styles.dataCard}>
    {!prompts.length ? <RadarEmpty>조건에 맞는 질문이 없습니다.</RadarEmpty> : <div className={styles.answerList}>{prompts.map((prompt) => {
      const records = responses.filter((response) => response.prompt_id === prompt.id);
      const rates = gloryRates(records);
      const answers = details.filter((response) => response.prompt_id === prompt.id);
      const names = [...new Set(mentions.filter((mention) => records.some((response) => response.id === mention.response_id) && mention.status === "matched" && mention.clinic_id).map((mention) => clinicNames.get(mention.clinic_id!) ?? mention.raw_name))];
      return <article className={styles.answerCard} key={prompt.id}>
        <div className={styles.rowHeading}><strong>{prompt.question}</strong><StatusBadge status={rates.visible ? "live" : rates.misses ? "off" : "draft"}>{rates.visible ? "글로리 나옴" : rates.pending ? "검수 대기" : rates.misses ? "글로리 안 나옴" : "측정 전"}</StatusBadge></div>
        <small>{typeLabel(promptType(prompt))} · 월 {prompt.search_volume.toLocaleString("ko-KR")}회{rates.total ? ` · 노출 ${rates.visible} / 미노출 ${rates.misses} / 검수 ${rates.pending}` : ""}</small>
        {names.length ? <p className={styles.dataNote}>추천 병원 · {names.join(" · ")}</p> : null}
        {answers.map((response) => <details key={response.id} className={styles.responseDetails}>
          <summary><span>{providerLabel(response.provider)} · {response.repeat_no}회</span><span>{response.glory_mentioned === null ? "검수 대기" : response.glory_mentioned ? `글로리 ${response.glory_rank}위` : "글로리 안 나옴"}{response.glory_cited ? " · 인용 있음" : ""}</span></summary>
          <div className={styles.responseBody}>
            <small>{response.model} · 검색 {response.web_search_count}회 · {response.input_tokens + response.output_tokens} 토큰</small>
            <ol className={styles.mentionList}>{mentions.filter((mention) => mention.response_id === response.id).sort((a, b) => a.rank - b.rank).map((mention) => <li key={mention.id}>{mention.rank}. {mention.clinic_id ? clinicNames.get(mention.clinic_id) ?? mention.raw_name : mention.raw_name}{mention.status === "review" ? " · 검수 대기" : mention.status === "ignored" ? " · 제외" : ""}</li>)}</ol>
            <pre>{response.raw_response || "원문 보관 기간(180일)이 지났습니다. 집계 결과는 유지됩니다."}</pre>
            {response.citation_urls.length ? <><strong>인용 출처</strong><ul className={styles.sourceList}>{response.citation_urls.map((url) => <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a></li>)}</ul></> : null}
            {response.source_urls.some((url) => !response.citation_urls.includes(url)) ? <details><summary>추가 검색 출처 보기</summary><ul className={styles.sourceList}>{response.source_urls.filter((url) => !response.citation_urls.includes(url)).map((url) => <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a></li>)}</ul></details> : null}
          </div>
        </details>)}
      </article>;
    })}</div>}
  </AdminCard>;
}

export function GapList({ gaps, total }: { gaps: ReturnType<typeof questionGaps>; total: number }) {
  return <AdminCard heading="다음 칼럼 후보" className={styles.dataCard} actions={<span className={styles.dataNote}>{gaps.length}개 질문 · 미노출 횟수 순</span>}>
    {gaps.length ? <div className={styles.gapRows}>{gaps.map((gap) => <article key={gap.prompt.id}>
      <div><span className={styles.gapTag}>AI 미노출 {gap.misses}/{gap.verified}회</span><strong>{gap.prompt.question}</strong><small>월 {gap.prompt.search_volume.toLocaleString("ko-KR")}회 · {typeLabel(promptType(gap.prompt))}{gap.prompt.column_id ? " · 연결 칼럼 있음" : " · 칼럼 없음"}</small></div>
      {allowedQuestion(gap.prompt.question) ? <AdminLink href={writeHref(gap.prompt)} variant="primary">이 질문으로 칼럼 쓰기 →</AdminLink> : <small>질문 관리에서 표현 확인</small>}
    </article>)}</div> : <RadarEmpty title={total ? "미노출 질문 없음" : "측정 전"}>{total ? "현재 확인한 답변에서 다음 칼럼 후보가 없습니다." : "측정이 완료되면 글로리 미노출 질문과 검색량을 확인할 수 있습니다."}</RadarEmpty>}
  </AdminCard>;
}

type Series = ReturnType<typeof weeklySeries>;
export function TrendChart({ series, links, trafficStatus }: { series: Series; links: GeoColumnLink[]; trafficStatus: "ok" | "error" | "unconfigured" }) {
  const width = 920, left = 58, right = 62, top = 35, bottom = 260, plot = width - left - right;
  const first = series[0]?.week ?? "", last = series.at(-1)?.week ?? "";
  const interval = plot / Math.max(1, series.length);
  const x = (index: number) => left + interval * (index + 0.5);
  const y = (value: number) => bottom - (bottom - top) * value;
  const maxTraffic = Math.max(1, ...series.map((item) => (item.traffic?.chatgpt ?? 0) + (item.traffic?.perplexity ?? 0)));
  const eventGroups = new Map<string, GeoColumnLink[]>();
  for (const link of links) {
    if (link.published_at < first || link.published_at > shiftGeoDay(last, 6)) continue;
    const events = eventGroups.get(link.published_at) ?? [];
    if (!events.some((item) => item.column_id === link.column_id)) events.push(link);
    eventGroups.set(link.published_at, events);
  }
  const colors = { mentionRate: "#a66a53", citationRate: "#678276" };
  return <AdminCard heading="주간 언급률과 인용률" className={styles.dataCard}>
    <div className={styles.chartLegend}><span><i style={{ background: colors.mentionRate }} />글로리 언급률</span><span><i style={{ background: colors.citationRate }} />도메인 인용률</span><span><i className={styles.publicationDot} />칼럼 발행</span>{trafficStatus === "ok" ? <><span><i style={{ background: "#b6c6bd" }} />ChatGPT 유입</span><span><i style={{ background: "#daccad" }} />Perplexity 유입</span></> : <span>{trafficStatus === "error" ? "GA4 연결 상태 확인" : "GA4 연결 후 표시"}</span>}</div>
    <div className={styles.chartScroll}>
      <svg viewBox={`0 0 ${width} 310`} role="img" aria-label="주별 글로리 언급률, 인용률, 칼럼 발행일 및 AI 유입 수" className={styles.trendChart}>
        {[0, .25, .5, .75, 1].map((value) => <g key={value}><line x1={left} x2={width - right} y1={y(value)} y2={y(value)} stroke="#dedbd6" strokeDasharray="3 5" /><text x={left - 10} y={y(value) + 4} textAnchor="end">{Math.round(value * 100)}%</text>{trafficStatus === "ok" ? <text x={width - right + 10} y={y(value) + 4}>{Math.round(maxTraffic * value)}회</text> : null}</g>)}
        {series.map((point, index) => {
          const one = (point.traffic?.chatgpt ?? 0) / maxTraffic, two = (point.traffic?.perplexity ?? 0) / maxTraffic;
          const barWidth = Math.max(3, Math.min(23, interval * .5));
          return <g key={point.week}>{trafficStatus === "ok" && point.traffic ? <><rect x={x(index) - barWidth / 2} y={y(one)} width={barWidth} height={bottom - y(one)} fill="#b6c6bd" opacity=".75"><title>ChatGPT {point.traffic.chatgpt} 세션</title></rect><rect x={x(index) - barWidth / 2} y={y(one + two)} width={barWidth} height={y(one) - y(one + two)} fill="#daccad" opacity=".8"><title>Perplexity {point.traffic.perplexity} 세션</title></rect></> : null}
            {index % Math.max(1, Math.ceil(series.length / 8)) === 0 ? <text x={x(index)} y={bottom + 21} textAnchor="middle">{point.week.slice(5).replace("-", ".")}</text> : null}</g>;
        })}
        {(["mentionRate", "citationRate"] as const).map((metric) => <g key={metric}>{series.map((point, index) => {
          const value = point[metric], previous = series[index - 1]?.[metric];
          return value === null ? null : <g key={point.week}>{typeof previous === "number" ? <line x1={x(index - 1)} x2={x(index)} y1={y(previous)} y2={y(value)} stroke={colors[metric]} strokeWidth="2.5" strokeDasharray={metric === "citationRate" ? "5 4" : undefined} /> : null}<circle cx={x(index)} cy={y(value)} r={metric === "citationRate" ? 3 : 5} stroke="#fff" strokeWidth="1.5" fill={colors[metric]}><title>{point.week} · {percent(value)}</title></circle></g>;
        })}</g>)}
        {[...eventGroups.entries()].map(([day, events]) => {
          const index = series.findIndex((point) => point.week === weekStart(day));
          if (index < 0) return null;
          const offset = (new Date(`${day}T00:00:00Z`).getTime() - new Date(`${series[index].week}T00:00:00Z`).getTime()) / 86_400_000;
          const position = left + interval * (index + (offset + .5) / 7);
          return <g key={day}><line x1={position} x2={position} y1={top} y2={bottom} stroke="#bca081" strokeDasharray="2 5" /><circle cx={position} cy={top - 12} r="5" fill="#a6854f"><title>{day} · {events.map((item) => item.title).join(" / ")}</title></circle></g>;
        })}
      </svg>
    </div>
    {!series.some((point) => point.total) ? <p className={styles.dataNote}>측정 전 · 첫 측정 완료 후 언급률과 인용률이 표시됩니다.</p> : null}
    <details className={styles.chartDetails}><summary>주별 수치와 발행일 확인</summary><AdminTable><thead><tr><th>주 시작일</th><th>언급률</th><th>인용률</th><th>답변</th>{trafficStatus === "ok" ? <><th>ChatGPT</th><th>Perplexity</th></> : null}</tr></thead><tbody>{series.map((point) => <tr key={point.week}><td>{point.week}</td><td>{percent(point.mentionRate)}</td><td>{percent(point.citationRate)}</td><td>{point.total}</td>{trafficStatus === "ok" ? <><td>{point.traffic?.chatgpt ?? "—"}</td><td>{point.traffic?.perplexity ?? "—"}</td></> : null}</tr>)}</tbody></AdminTable>
      <ul className={styles.publicationList}>{[...eventGroups.entries()].flatMap(([date, events]) => events.map((event) => <li key={`${date}:${event.column_id}`}><time>{date}</time><Link href={`/column/${encodeURIComponent(event.slug)}`}>{event.title}</Link></li>))}</ul></details>
  </AdminCard>;
}

export function QuestionTrends({ links, prompts, responses }: { links: GeoColumnLink[]; prompts: GeoPrompt[]; responses: GeoResponse[] }) {
  const changes = publishedQuestionChanges(links, prompts, responses).sort((a, b) => Number(b.improved) - Number(a.improved) || b.link.published_at.localeCompare(a.link.published_at));
  const visibility = (rates: ReturnType<typeof gloryRates>) => rates.visible ? "나옴" : rates.verified ? "안 나옴" : rates.pending ? "검수 중" : "측정 전";
  return <AdminCard heading="칼럼 발행 전후 질문 변화" className={styles.dataCard}>
    {changes.length ? <div className={styles.gapRows}>{changes.map(({ link, prompt, prior, current, improved }) => <article key={`${link.column_id}:${prompt.id}`}><div><small>{link.published_at} 발행 · <Link href={`/column/${encodeURIComponent(link.slug)}`}>{link.title}</Link></small><strong>{prompt.question}</strong><small>{prior.verified ? percent(prior.mentionRate) : "발행 전 측정 없음"} → {current.verified ? percent(current.mentionRate) : "발행 후 측정 전"}</small></div><StatusBadge status={improved ? "live" : "draft"}>{visibility(prior)} → {visibility(current)}</StatusBadge></article>)}</div> : <RadarEmpty>칼럼이 발행되면 연결 질문의 전후 측정 결과가 표시됩니다.</RadarEmpty>}
  </AdminCard>;
}

export function MonthlyReport({ month, prompts, responses, region }: { month: string; prompts: GeoPrompt[]; responses: GeoResponse[]; region: string }) {
  const report = monthlyReport(month, prompts, responses);
  const delta = report.current.mentionRate !== null && report.previous.mentionRate !== null ? (report.current.mentionRate - report.previous.mentionRate) * 100 : null;
  return <article data-geo-report className={styles.report}>
    <header><div><span>GLORY CLINIC · GEO 레이더</span><h2>{month.replace("-", "년 ")}월 보고서</h2><p>{region} · 공식 웹 검색 API 측정</p></div><PrintReport /></header>
    <div className={styles.reportSummary}><div><span>언급률</span><strong>{percent(report.current.mentionRate)}</strong><small>전월 {percent(report.previous.mentionRate)}{delta !== null ? ` · ${delta >= 0 ? "+" : ""}${delta.toFixed(1)}%p` : ""}</small></div><div><span>인용률</span><strong>{percent(report.current.citationRate)}</strong><small>전월 {percent(report.previous.citationRate)}</small></div><div><span>확인 답변</span><strong>{report.current.total}개</strong><small>검수 중 {report.current.pending}개</small></div></div>
    <section><h3>새로 노출된 질문</h3>{report.newExposure.length ? <ul>{report.newExposure.map((prompt) => <li key={prompt.id}>{prompt.question}</li>)}</ul> : <p>{report.current.total ? "전월 미노출에서 이번 달 노출로 바뀐 질문이 없습니다." : "측정 전"}</p>}</section>
    <section><h3>다음 칼럼 추천</h3>{report.nextColumns.length ? <ol>{report.nextColumns.map(({ prompt, misses, verified }) => <li key={prompt.id}><strong>{prompt.question}</strong><small>미노출 {misses}/{verified}회 · 월 {prompt.search_volume.toLocaleString("ko-KR")}회</small>{allowedQuestion(prompt.question) ? <Link className={styles.noPrint} href={writeHref(prompt)}>칼럼 쓰기 →</Link> : null}</li>)}</ol> : <p>미노출 측정 질문이 없습니다.</p>}</section>
    <footer>월별 성공적으로 분석한 응답을 기준으로 집계했습니다.</footer>
  </article>;
}

export function CostOverview({ budget, costs }: { budget: GeoBudget; costs: CostRow[] }) {
  const ratio = budget.limit ? budget.spent / budget.limit : 1;
  return <AdminCard heading="이번 달 비용" className={styles.dataCard}>
    <div className={styles.costMeter}><strong>{formatUsd(budget.spent)}</strong><span>/ {formatUsd(budget.limit)} · {Math.round(ratio * 100)}%</span><progress value={Math.min(1, ratio)} max={1} aria-label="월 예산 사용량" /></div>
    {ratio >= budget.warning_ratio ? <p className={styles.actionError}>{ratio >= 1 ? "월 예산 100% · 신규 측정과 AI 호출 중단" : "월 예산 80% 이상 사용 · 남은 한도 확인"}</p> : null}
    <p className={styles.dataNote}>실제 보고 비용은 우선 기록하며, 토큰·검색 단가 추정과 응답 미확인 요청의 예약 비용을 합산합니다. 예상 비용이 남은 한도보다 큰 요청은 대기합니다.</p>
    <AdminTable><thead><tr><th>AI / 모델</th><th>호출</th><th>토큰</th><th>검색</th><th>USD</th></tr></thead><tbody>{geoProviders.flatMap((provider) => {
      const items = costs.filter((cost) => cost.provider === provider.key);
      const models = [...new Set(items.map((item) => item.model))];
      return (models.length ? models : ["—"]).map((model) => {
        const rows = items.filter((item) => item.model === model);
        return <tr key={`${provider.key}:${model}`}><th scope="row">{provider.label}<small className={styles.ownLabel}>{model}</small></th><td>{rows.length}</td><td>{rows.reduce((sum, row) => sum + row.input_tokens + row.output_tokens, 0).toLocaleString("ko-KR")}</td><td>{rows.reduce((sum, row) => sum + row.web_search_count, 0)}</td><td>{formatUsd(rows.reduce((sum, row) => sum + Number(row.amount_usd), 0), 4)}</td></tr>;
      });
    })}</tbody></AdminTable>
  </AdminCard>;
}

