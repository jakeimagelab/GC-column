"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AdminButton, AdminInput, AdminLabel, AdminSelect } from "@/app/admin/ui";
import { addRadarClinicAlias, collectRegionClinics, excludeRadarClinic, resolveRadarReview, saveRadarBudget, saveRadarSchedule, startRadarMeasurement } from "@/app/admin/geoMeasureActions";
import { geoRegions, providerLabel, type GeoBudget, type GeoClinic, type RegionKey } from "@/lib/geo-radar/measureTypes";
import type { PendingReview } from "@/lib/geo-radar/measurementStore";
import styles from "./radar.module.css";

type Result = { ok: boolean; message: string; runId?: string };
function useRadarAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result | null>(null);
  function run(action: () => Promise<Result>, onSuccess?: (result: Result) => void) {
    start(async () => {
      try {
        const response = await action();
        setResult(response);
        if (response.ok) { onSuccess?.(response); router.refresh(); }
      } catch { setResult({ ok: false, message: "연결 상태를 확인한 후 다시 시도해 주세요." }); }
    });
  }
  return { pending, result, run };
}
function Feedback({ result }: { result: Result | null }) {
  return result ? <p className={result.ok ? styles.actionSuccess : styles.actionError} role={result.ok ? "status" : "alert"}>{result.message}</p> : null;
}

export function StartMeasurement({ region, disabled, reason }: { region: RegionKey; disabled: boolean; reason?: string }) {
  const action = useRadarAction();
  return <div className={styles.actionGroup}>
    <AdminButton variant="primary" disabled={disabled || action.pending} onClick={() => action.run(() => startRadarMeasurement(region))}>{action.pending ? "측정 등록 중…" : "+ 새 측정 시작"}</AdminButton>
    {reason && disabled ? <small>{reason}</small> : null}<Feedback result={action.result} />
  </div>;
}

export function CollectClinics({ region, disabled, reason }: { region: RegionKey; disabled: boolean; reason?: string }) {
  const action = useRadarAction();
  return <div className={styles.actionGroup}>
    <AdminButton variant="primary" disabled={disabled || action.pending} onClick={() => action.run(() => collectRegionClinics(region))}>{action.pending ? "등록 중…" : "병원 목록 가져오기"}</AdminButton>
    {disabled && reason ? <small>{reason}</small> : null}<Feedback result={action.result} />
  </div>;
}

export function RadarAutoRefresh({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 15_000);
    return () => window.clearInterval(timer);
  }, [enabled, router]);
  return null;
}

export function ClinicRowActions({ clinic }: { clinic: GeoClinic }) {
  const action = useRadarAction();
  const [alias, setAlias] = useState("");
  return <div className={styles.clinicActions}>
    <details><summary>별칭 추가</summary>
      <form className={styles.inlineForm} onSubmit={(event) => { event.preventDefault(); action.run(() => addRadarClinicAlias(clinic.id, alias), () => setAlias("")); }}>
        <AdminInput aria-label={`${clinic.canonical_name} 별칭`} placeholder="별칭 입력" value={alias} onChange={(event) => setAlias(event.target.value)} required maxLength={120} />
        <AdminButton type="submit" disabled={action.pending || alias.trim().length < 2}>저장</AdminButton>
      </form>
    </details>
    {!clinic.is_glory ? <AdminButton variant="ghost" disabled={action.pending} onClick={() => action.run(() => excludeRadarClinic(clinic.id, !clinic.excluded))}>{clinic.excluded ? "다시 포함" : "제외"}</AdminButton> : null}
    <Feedback result={action.result} />
  </div>;
}

export function ReviewCard({ review, clinics }: { review: PendingReview; clinics: Pick<GeoClinic, "id" | "canonical_name" | "address" | "is_glory">[] }) {
  const action = useRadarAction();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(review.proposed_clinic_id ?? "");
  const [name, setName] = useState(review.raw_name);
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [finished, setFinished] = useState(false);
  const choices = clinics.filter((clinic) => (!clinic.is_glory || review.possible_glory) && (clinic.id === selected || clinic.id === review.proposed_clinic_id || (search.trim() ? `${clinic.canonical_name} ${clinic.address}`.toLowerCase().includes(search.trim().toLowerCase()) : clinic.canonical_name.includes(review.raw_name.replace(/의원|피부과|클리닉/g, ""))))).slice(0, 40);
  const complete = () => setFinished(true);
  return <article className={styles.reviewCard}>
    <div className={styles.rowHeading}><strong>{review.raw_name}</strong><small>{providerLabel(review.provider)} · {Math.round(review.confidence * 100)}% 자동 매칭 확신</small></div>
    <p>{review.question}</p><blockquote>{review.snippet || "보관 기간이 지난 응답입니다."}</blockquote>
    {finished ? <Feedback result={action.result} /> : <>
      <div className={styles.reviewFields}>
        <AdminLabel>병원 검색<AdminInput value={search} onChange={(event) => setSearch(event.target.value)} placeholder="이름 또는 주소" /></AdminLabel>
        <AdminLabel>기존 병원 연결<AdminSelect value={choices.some((clinic) => clinic.id === selected) ? selected : ""} onChange={(event) => setSelected(event.target.value)}><option value="">병원 선택</option>{choices.map((clinic) => <option value={clinic.id} key={clinic.id}>{clinic.canonical_name} · {clinic.address}</option>)}</AdminSelect></AdminLabel>
      </div>
      <div className={styles.inlineForm}><AdminButton variant="primary" disabled={!selected || !choices.some((clinic) => clinic.id === selected) || action.pending} onClick={() => action.run(() => resolveRadarReview(review.reviewId, selected, false), complete)}>연결 확정</AdminButton>
        <AdminButton disabled={action.pending} onClick={() => action.run(() => resolveRadarReview(review.reviewId, null, true), complete)}>병원명 아님 · 제외</AdminButton></div>
      <details><summary>등록되지 않은 병원 추가</summary>
        <form className={styles.reviewFields} onSubmit={(event) => { event.preventDefault(); action.run(() => resolveRadarReview(review.reviewId, null, false, { name, address, phone }), complete); }}>
          <AdminLabel>병원명<AdminInput value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} /></AdminLabel>
          <AdminLabel>주소<AdminInput value={address} onChange={(event) => setAddress(event.target.value)} required maxLength={300} /></AdminLabel>
          <AdminLabel>전화번호 (선택)<AdminInput value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={30} /></AdminLabel>
          <AdminButton type="submit" disabled={action.pending || !name.trim() || !address.trim()}>새 병원으로 확정</AdminButton>
        </form>
      </details>
      <Feedback result={action.result} />
    </>}
  </article>;
}

export function BudgetSettings({ budget, schedule }: { budget: GeoBudget; schedule: RegionKey }) {
  const action = useRadarAction();
  const [project, setProject] = useState(String(budget.project_limit));
  const [global, setGlobal] = useState(String(budget.global_limit));
  const [region, setRegion] = useState(schedule);
  return <div className={styles.settingsForms}>
    <form className={styles.reviewFields} onSubmit={(event) => { event.preventDefault(); action.run(() => saveRadarBudget(Number(project), Number(global))); }}>
      <AdminLabel>글로리 월 예산 (USD)<AdminInput required type="number" min="0" max="100000" step="0.01" value={project} onChange={(event) => setProject(event.target.value)} /></AdminLabel>
      <AdminLabel>전체 월 예산 (USD)<AdminInput required type="number" min="0" max="100000" step="0.01" value={global} onChange={(event) => setGlobal(event.target.value)} /></AdminLabel>
      <AdminButton type="submit" disabled={action.pending}>예산 저장</AdminButton>
    </form>
    <form className={styles.reviewFields} onSubmit={(event) => { event.preventDefault(); action.run(() => saveRadarSchedule(region)); }}>
      <AdminLabel>매주 월요일 오전 6시 측정 지역<AdminSelect value={region} onChange={(event) => setRegion(event.target.value as RegionKey)}>{geoRegions.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</AdminSelect></AdminLabel>
      <AdminButton type="submit" disabled={action.pending}>정기 측정 지역 저장</AdminButton>
    </form>
    <Feedback result={action.result} />
  </div>;
}

export function PrintReport() { return <AdminButton onClick={() => window.print()} className={styles.noPrint}>PDF 저장</AdminButton>; }
