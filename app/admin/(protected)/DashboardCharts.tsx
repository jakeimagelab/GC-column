import type { Ga4Day } from "@/lib/ga4";
import { ga4Sources, type Ga4Source } from "@/lib/ga4Sources";
import styles from "./dashboard.module.css";

const number = new Intl.NumberFormat("ko-KR");
const dateLabel = (date: string) => date.slice(5).replace("-", ".");
const path = (values: number[], x: (i: number) => number, y: (v: number) => number) =>
  values.map((value, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(2)},${y(value).toFixed(2)}`).join(" ");

export function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const points = values.length === 1 ? [values[0], values[0]] : values;
  return (
    <svg className={styles.sparkline} viewBox="0 0 124 40" aria-hidden="true">
      <path d={path(points, i => 2 + i * 120 / (points.length - 1), value => max === min ? 20 : 32 - (value - min) * 28 / (max - min))}
        fill="none" stroke="#A6854F" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function niceStep(max: number) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(1, max) / 4));
  return Math.max(1, Math.ceil(max / 4 / unit) * unit);
}

export function VisitorTrend({ current, previous, periodLabel }: { current: Ga4Day[]; previous: Ga4Day[]; periodLabel: string }) {
  const values = current.map(day => day.visitors);
  const prior = previous.map(day => day.visitors);
  const step = niceStep(Math.max(...values, ...prior, 0));
  const x = (index: number) => current.length === 1 ? 392 : 40 + index * 704 / (current.length - 1);
  const y = (value: number) => 226 - value / (step * 4) * 210;
  const last = current[current.length - 1];
  const lastX = x(current.length - 1);
  const lastY = y(last.visitors);
  const line = path(values, x, y);
  const tooltipX = Math.max(40, Math.min(lastX - 122, 632));
  const tooltipY = Math.max(10, Math.min(lastY - 18, 184));
  return <>
    <div className={styles.trendLegend}><span>{periodLabel}</span><span>{periodLabel === "이번 주" ? "지난주" : "직전 기간"}</span></div>
    <svg className={styles.trend} viewBox="0 0 760 260" role="img" aria-label={`일별 방문자 비교. ${dateLabel(last.date)} 방문자 ${number.format(last.visitors)}명`}>
      <defs><linearGradient id="visitor-area" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
        <stop stopColor="#A6854F" stopOpacity=".28"/><stop offset="1" stopColor="#A6854F" stopOpacity="0"/>
      </linearGradient></defs>
      {Array.from({ length: 5 }, (_, i) => i * step).map(value => <g key={value}>
        <text x="31" y={y(value) + 4} textAnchor="end">{number.format(value)}</text>
        <line x1="40" x2="744" y1={y(value)} y2={y(value)} stroke="#EFE8E0"/>
      </g>)}
      <path d={path(prior, x, y)} fill="none" stroke="#D8CCBF" strokeWidth="2" strokeDasharray="5 5"/>
      {values.length > 1 ? <path d={`${line} L${lastX},226 L${x(0)},226 Z`} fill="url(#visitor-area)"/> : null}
      <path d={line} fill="none" stroke="#A6854F" strokeWidth="3" strokeLinejoin="round"/>
      {prior.length === 1 ? <circle cx={x(0)} cy={y(prior[0])} r="7" fill="none" stroke="#D8CCBF" strokeWidth="2" strokeDasharray="3 2"/> : null}
      {current.slice(0, -1).map((day, i) => <circle key={day.date} cx={x(i)} cy={y(day.visitors)} r="3" fill="#fff" stroke="#A6854F" strokeWidth="1.5"/>)}
      {current.map((day, i) => i === current.length - 1 || i % Math.ceil(current.length / 7) === 0 ?
        <text key={day.date} x={x(i)} y="250" textAnchor="middle">{dateLabel(day.date)}</text> : null)}
      <circle cx={lastX} cy={lastY} r="5" fill="#B4553A"/>
      <g className={styles.chartTip} transform={`translate(${tooltipX},${tooltipY})`}>
        <rect width="112" height="44" rx="8" fill="#2A211C"/>
        <text x="12" y="17">{dateLabel(last.date)} (오늘)</text>
        <text x="12" y="35">방문자 {number.format(last.visitors)}명</text>
      </g>
    </svg>
  </>;
}

const sourceColors = { naver:"#03C75A", google:"#4285F4", direct:"#A6854F", social:"#E8B74A", ai:"#B4553A", other:"#CFC4B8" };
const orderedSources = (Object.keys(sourceColors) as Ga4Source[]).map(key => ga4Sources.find(source => source.key === key)!);
export function SourceDonut({ sources, total }: { sources: Record<Ga4Source, number>; total: number }) {
  const shares = orderedSources.map(({ key }) => total ? sources[key] * 100 / total : 0);
  return <div className={styles.sourceBreakdown}>
    <svg className={styles.donut} viewBox="0 0 180 180" role="img" aria-label={`전체 세션 ${number.format(total)}`}>
      <circle cx="90" cy="90" r="70" fill="none" stroke="#EFE8E0" strokeWidth="22"/>
      {orderedSources.map(({ key }, index) => {
        const share = shares[index];
        const start = shares.slice(0, index).reduce((sum, value) => sum + value, 0);
        return share > 0 ? <circle key={key} cx="90" cy="90" r="70" pathLength="100" fill="none" stroke={sourceColors[key]}
          strokeWidth="22" strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={-start} transform="rotate(-90 90 90)"/> : null;
      })}
      <text x="90" y="80" textAnchor="middle">전체 세션</text>
      <text x="90" y="104" textAnchor="middle">{number.format(total)}</text>
    </svg>
    <ul className={styles.sources}>{orderedSources.map(({ key, label }) =>
      <li key={key} className={key === "ai" ? styles.highlightSource : ""}>
        <i aria-hidden="true" style={{background: sourceColors[key]}}/><span>{label}</span>
        <span>{number.format(sources[key])}</span><small>{total ? (sources[key] * 100 / total).toFixed(1) : "0.0"}%</small>
      </li>)}</ul>
  </div>;
}
