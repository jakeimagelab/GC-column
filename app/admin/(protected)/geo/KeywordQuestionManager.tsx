"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getTreatment, treatments } from "@/content/treatments";
import { AdminButton, AdminCard, AdminInput, AdminLabel, AdminSelect, StatusBadge } from "@/app/admin/ui";
import { importNaverKeywordWorkbooks, importNaverSearchAd, changeGeoRootStatus, createGeoVariant, changeGeoVariantStatus } from "@/app/admin/geoActions";
import type { KeywordWorkbook } from "@/lib/geo-radar/keywordWorkbook";
import { MAX_KEYWORDS_PER_IMPORT, keywordModifierLabels, type QuestionVariant, type RootQuestion } from "@/lib/geo-radar/types";
import styles from "./radar.module.css";

type PendingWorkbook = KeywordWorkbook & { name: string; id: string };
type ActionResult = { ok: boolean; message: string };
type Busy = "parse" | "api" | "save" | "manage";
const statusLabels = { draft: "초안", approved: "승인", rejected: "제외", archived: "보관" } as const;

export function KeywordQuestionManager({ roots, variants, status, naverAvailable, textAiAvailable, keywordCount, lastCollected }: {
  roots: RootQuestion[];
  variants: QuestionVariant[];
  status: "ready" | "migration" | "unavailable";
  naverAvailable: boolean;
  textAiAvailable: boolean;
  keywordCount: number;
  lastCollected: string | null;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [aiMode, setAiMode] = useState(false);
  const [workbooks, setWorkbooks] = useState<PendingWorkbook[]>([]);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [treatment, setTreatment] = useState("");
  const [questionStatus, setQuestionStatus] = useState("");
  const ready = status === "ready";
  const pendingCount = workbooks.reduce((sum, file) => sum + file.rows.length, 0);
  const variantsByRoot = new Map<string, QuestionVariant[]>();
  for (const variant of variants) variantsByRoot.set(variant.root_question_id, [...(variantsByRoot.get(variant.root_question_id) ?? []), variant]);
  const questions = roots.filter((root) => (!treatment || root.treatment_slug === treatment || root.treatment_slugs.includes(treatment))
    && (!questionStatus || root.status === questionStatus)).sort((a, b) => b.search_volume - a.search_volume || a.question.localeCompare(b.question, "ko"));

  async function loadFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!files.length) return;
    setBusy("parse");
    setFeedback(null);
    try {
      const { parseNaverWorkbook, MAX_WORKBOOK_BYTES } = await import("@/lib/geo-radar/keywordWorkbook");
      const results = await Promise.allSettled(files.map(async (file): Promise<PendingWorkbook> => {
        if (!file.name.toLowerCase().endsWith(".xlsx")) throw new Error(".xlsx 파일을 선택해 주세요.");
        if (file.size > MAX_WORKBOOK_BYTES) throw new Error("엑셀 파일은 12MB 이하로 올려 주세요.");
        const book = parseNaverWorkbook(await file.arrayBuffer());
        return { ...book, name: file.name, id: `${file.name}:${file.lastModified}:${file.size}` };
      }));
      const parsed = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      setWorkbooks((current) => [...new Map([...current, ...parsed].map((file) => [file.id, file])).values()]);
      const errors = results.flatMap((result, index) => result.status === "rejected" ? [`${files[index].name} · ${result.reason instanceof Error ? result.reason.message : "파일을 읽지 못했습니다."}`] : []);
      if (errors.length) setFeedback({ ok: false, message: errors.join("\n") });
    } catch {
      setFeedback({ ok: false, message: "엑셀 파일을 읽지 못했습니다. 파일 형식을 확인해 주세요." });
    } finally { setBusy(null); }
  }

  async function run(kind: Exclude<Busy, "parse">, action: () => Promise<ActionResult>) {
    setBusy(kind);
    setFeedback(null);
    try {
      const result = await action();
      setFeedback(result);
      if (result.ok) {
        if (kind === "save") setWorkbooks([]);
        router.refresh();
      }
      return result.ok;
    } catch {
      setFeedback({ ok: false, message: "작업을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요." });
      return false;
    } finally { setBusy(null); }
  }

  async function addVariant(event: FormEvent<HTMLFormElement>, rootId: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const ok = await run("manage", () => createGeoVariant(rootId, String(data.get("question") ?? ""), String(data.get("intent") ?? "")));
    if (ok) form.reset();
  }

  return <>
    <AdminCard heading="네이버 검색량 수집" className={styles.keywordImport} actions={
      <StatusBadge status={naverAvailable ? "live" : "off"}>{naverAvailable ? "네이버 API 연결" : "네이버 키 없음"}</StatusBadge>
    }>
      <p>대표 시술 6개와 주사 시술의 연관키워드를 수집해 같은 질문 유형으로 묶습니다.</p>
      <label><input type="checkbox" checked={aiMode && textAiAvailable} disabled={!textAiAvailable || busy !== null} onChange={event => setAiMode(event.target.checked)}/> AI 질문 문장 다듬기 {textAiAvailable ? "" : "· API 키 연결 후 사용 가능"}</label>
      <div className={styles.keywordButtons}>
        <AdminButton variant="primary" disabled={!naverAvailable || !ready || busy !== null} onClick={() => void run("api", () => importNaverSearchAd(aiMode))}>
          {busy === "api" ? "검색량 가져오는 중…" : "네이버에서 검색량 가져오기"}
        </AdminButton>
        <AdminButton disabled={busy !== null} onClick={() => fileInput.current?.click()}>
          {busy === "parse" ? "엑셀 읽는 중…" : "네이버 키워드 엑셀 올리기"}
        </AdminButton>
        <input ref={fileInput} type="file" accept=".xlsx" multiple hidden onChange={(event) => void loadFiles(event)} aria-label="네이버 키워드 엑셀 올리기" />
      </div>
      {!naverAvailable ? <p className={styles.keywordHint}>네이버 검색광고 키워드 도구에서 내려받은 엑셀(.xlsx) 파일을 여러 개 함께 올릴 수 있습니다.</p> : null}
      {status === "migration" ? <p className={styles.keywordWarning} role="status">Supabase에 0011_geo_keywords.sql을 적용하면 검색량을 저장할 수 있습니다.</p> : null}
      {status === "unavailable" ? <p className={styles.keywordWarning} role="alert">GEO 질문 데이터를 불러오지 못했습니다. 연결 상태를 확인한 뒤 다시 접속해 주세요.</p> : null}
      {workbooks.length ? <div className={styles.workbookList}>
        <div className={styles.workbookHead}><strong>엑셀 {workbooks.length}개 · {pendingCount.toLocaleString("ko-KR")}행</strong><small>첫 키워드로 추정한 기준 키워드를 확인해 주세요.</small></div>
        {workbooks.map((file) => <div key={file.id} className={styles.workbookRow}>
          <div><strong>{file.name}</strong><small>{file.rows.length.toLocaleString("ko-KR")}개 키워드</small></div>
          <AdminLabel>기준 키워드<AdminInput value={file.seed} maxLength={300} disabled={busy !== null}
            onChange={(event) => setWorkbooks((current) => current.map((item) => item.id === file.id ? { ...item, seed: event.target.value } : item))} /></AdminLabel>
          <AdminButton variant="ghost" disabled={busy !== null} aria-label={`${file.name} 제거`} onClick={() => setWorkbooks((current) => current.filter(({ id }) => id !== file.id))}>제거</AdminButton>
        </div>)}
        {pendingCount > MAX_KEYWORDS_PER_IMPORT ? <p className={styles.keywordWarning}>한 번에 키워드 10,000개까지 저장할 수 있습니다.</p> : null}
        <AdminButton variant="primary" disabled={!ready || busy !== null || pendingCount > MAX_KEYWORDS_PER_IMPORT || workbooks.some(({ seed }) => !seed.trim())}
          onClick={() => void run("save", () => importNaverKeywordWorkbooks(workbooks.map(({ seed, rows }) => ({ seed, rows })), aiMode))}>
          {busy === "save" ? "질문 집계·저장 중…" : "검색량 저장 및 질문 만들기"}
        </AdminButton>
      </div> : null}
      <p className={styles.keywordStats}>수집 키워드 {keywordCount.toLocaleString("ko-KR")}개 · 기본 질문 {roots.length.toLocaleString("ko-KR")}개{lastCollected ? ` · 최근 수집 ${new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" }).format(new Date(lastCollected))}` : ""}</p>
    </AdminCard>
    {feedback ? <div role={feedback.ok ? "status" : "alert"} className={`${styles.keywordFeedback} ${feedback.ok ? styles.keywordSuccess : styles.keywordWarning}`}>{feedback.message}</div> : null}
    <AdminCard heading="질문 목록" className={styles.questionRegister} actions={<span className={styles.keywordHint}>검색량 높은 순</span>}>
      <div className={styles.questionFilters}>
        <AdminLabel>시술<AdminSelect value={treatment} onChange={(event) => setTreatment(event.target.value)}>
          <option value="">전체 시술</option>{treatments.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
        </AdminSelect></AdminLabel>
        <AdminLabel>상태<AdminSelect value={questionStatus} onChange={(event) => setQuestionStatus(event.target.value)}>
          <option value="">전체 상태</option><option value="draft">초안</option><option value="approved">승인</option><option value="rejected">제외</option>
        </AdminSelect></AdminLabel>
        <span>{questions.length.toLocaleString("ko-KR")}개 질문</span>
      </div>
      {questions.length ? <ul className={styles.questionRows}>{questions.map((root) => {
        const children = variantsByRoot.get(root.id) ?? [];
        const selectedNames = root.treatment_slugs.map((slug) => getTreatment(slug)?.name).filter(Boolean).join(" · ");
        return <li key={root.id}>
          <div className={styles.questionRow}>
            <div><strong>{root.question}</strong><small>{selectedNames || getTreatment(root.treatment_slug ?? "")?.name || "시술 미지정"} · {root.modifier ? keywordModifierLabels[root.modifier] : "기본 질문"}</small></div>
            <strong className={styles.questionVolume}>월 {root.search_volume.toLocaleString("ko-KR")}회</strong>
            <StatusBadge status={root.status === "approved" ? "live" : root.status === "draft" ? "draft" : "off"}>{statusLabels[root.status]}</StatusBadge>
          </div>
          <details className={styles.variantDetails}>
            <summary>베리에이션 {children.length}개 · 질문 관리</summary>
            <div className={styles.variantActions}>
              {root.status !== "approved" ? <AdminButton disabled={busy !== null} onClick={() => void run("manage", () => changeGeoRootStatus(root.id, "approved"))}>질문 승인</AdminButton> : null}
              {root.status !== "rejected" ? <AdminButton variant="ghost" disabled={busy !== null} onClick={() => void run("manage", () => changeGeoRootStatus(root.id, "rejected"))}>추천 제외</AdminButton> : <AdminButton disabled={busy !== null} onClick={() => void run("manage", () => changeGeoRootStatus(root.id, "draft"))}>초안으로 복원</AdminButton>}
            </div>
            {children.map((variant) => <div key={variant.id} className={styles.variantRow}>
              <span>{variant.question}{variant.intent ? <small> · {variant.intent}</small> : null}</span>
              <StatusBadge status={variant.status === "approved" ? "live" : variant.status === "draft" ? "draft" : "off"}>{statusLabels[variant.status]}</StatusBadge>
              {variant.status !== "approved" ? <AdminButton disabled={busy !== null} onClick={() => void run("manage", () => changeGeoVariantStatus(variant.id, "approved"))}>승인</AdminButton> : <AdminButton variant="ghost" disabled={busy !== null} onClick={() => void run("manage", () => changeGeoVariantStatus(variant.id, "rejected"))}>제외</AdminButton>}
            </div>)}
            <form className={styles.variantForm} onSubmit={(event) => void addVariant(event, root.id)}>
              <AdminInput name="question" aria-label="베리에이션 질문" placeholder="다른 표현의 질문 입력" maxLength={180} required />
              <AdminSelect name="intent" aria-label="질문 유형"><option value="">유형 선택</option>{["지역", "대상", "상황", "걱정", "조합"].map((item) => <option key={item}>{item}</option>)}</AdminSelect>
              <AdminButton type="submit" disabled={busy !== null}>+ 베리에이션 추가</AdminButton>
            </form>
          </details>
        </li>;
      })}</ul> : <p className={styles.keywordHint}>{roots.length ? "조건에 맞는 질문이 없습니다." : "네이버 검색량을 가져오면 시술별 질문이 자동으로 생성됩니다."}</p>}
    </AdminCard>
  </>;
}
