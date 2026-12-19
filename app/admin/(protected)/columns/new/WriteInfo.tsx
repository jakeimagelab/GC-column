"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { getCategory, getTreatment, treatments } from "@/content/treatments";
import { columnDefaults } from "@/lib/adminColumns";
import { createColumn } from "@/app/admin/columnActions";
import { featuredTreatmentSlugs } from "@/lib/geo-radar/treatmentAliases";
import { relatedFaqs } from "@/lib/geo-radar/recommendQuestions";
import { GEO_QUESTIONS_PATH, type QuestionRecommendation } from "@/lib/geo-radar/types";
import { AdminButton, AdminTextarea, AdminLabel, AdminLink, Chip } from "@/app/admin/ui";
import styles from "./newColumn.module.css";

const featuredTreatments = featuredTreatmentSlugs.flatMap((slug) => getTreatment(slug) ?? []);
const otherTreatments = treatments.filter(({ slug }) => !featuredTreatmentSlugs.includes(slug));
const recommendationLabels = { urgent: "급함", popular: "인기", reader: "질문함", variant: "베리에이션" } as const;

export function WriteInfo({ host, nextNumber, concerns, error, recommendations = [], relatedQuestions = [], initialQuestion }: {
  host: string;
  nextNumber: string;
  concerns: { key: string; label: string }[];
  error?: string;
  recommendations?: QuestionRecommendation[];
  relatedQuestions?: QuestionRecommendation[];
  initialQuestion?: QuestionRecommendation;
}) {
  const [title, setTitle] = useState(initialQuestion?.question ?? "");
  const [selected, setSelected] = useState<string[]>(() => initialQuestion?.treatmentSlugs.filter((slug) => Boolean(getTreatment(slug))) ?? []);
  const [activeQuestion, setActiveQuestion] = useState<string | null>(initialQuestion?.id ?? null);
  const [recommendationPage, setRecommendationPage] = useState(() => Math.max(0, Math.floor(recommendations.findIndex((item) => item.id === initialQuestion?.id) / 4)));
  const [checkedFaqs, setCheckedFaqs] = useState<string[]>(() => relatedFaqs(relatedQuestions, selected, title).slice(0, 3).map(({ id }) => id));
  const moreTreatments = useRef<HTMLDetailsElement>(null);
  const defaults = columnDefaults(selected[0]);
  const pageCount = Math.max(1, Math.ceil(recommendations.length / 4));
  const page = recommendationPage % pageCount;
  const visibleRecommendations = recommendations.slice(page * 4, page * 4 + 4);
  const faqCandidates = relatedFaqs(relatedQuestions, selected, title);

  function setTreatments(slugs: string[], question = title) {
    setSelected(slugs);
    setCheckedFaqs(relatedFaqs(relatedQuestions, slugs, question).slice(0, 3).map(({ id }) => id));
    if (slugs.some((slug) => !featuredTreatmentSlugs.includes(slug)) && moreTreatments.current) moreTreatments.current.open = true;
  }

  function pickQuestion(item: QuestionRecommendation) {
    setTitle(item.question);
    setActiveQuestion(item.id);
    setTreatments(item.treatmentSlugs.filter((slug) => Boolean(getTreatment(slug))), item.question);
  }

  const chip = ({ slug, name }: (typeof treatments)[number]) => <Chip key={slug} checked={selected.includes(slug)} onChange={(event) => {
    const checked = event.currentTarget.checked;
    setTreatments(checked ? [...selected, slug] : selected.filter((item) => item !== slug));
  }}>{name}</Chip>;
  return <div data-admin-basic data-admin-compact>
    <header className={styles.basicBar}>
      <Link href="/admin/columns/new">← 시작 방법 다시 고르기</Link>
      <span>새 칼럼 · 기본 포맷</span>
    </header>
    <form className={styles.basicForm} action={createColumn}>
      <header>
        <span className={styles.stepLabel}>STEP 1 · 기본 정보</span>
        <h1>어떤 질문에 답하는 칼럼인가요?</h1>
        <p>환자가 실제로 묻는 말 그대로 쓰면, 그게 제목이 되고 검색·AI 답변에도 그대로 쓰입니다.</p>
      </header>
      {error ? <p role="alert">{error === "input" ? "질문과 시술 선택을 확인해 주세요." : "초안을 만들지 못했습니다."}</p> : null}
      <AdminLabel>
        <span>환자가 실제로 묻는 질문 <i aria-hidden="true">*</i></span>
        <AdminTextarea required name="title" rows={2} maxLength={180} placeholder="세르프(XERF)와 써마지FLX의 차이, 누구에게 맞을까요?"
          value={title} onChange={(event) => { setTitle(event.target.value.replace(/[\r\n]+/g, " ")); setActiveQuestion(null); }} />
        <span className={styles.titleHint}><span>{activeQuestion ? "추천 질문에서 골랐어요 · 직접 고쳐도 됩니다" : '예: "울쎄라 300샷과 400샷, 효과 차이?"'}</span><span>{Array.from(title).length}자</span></span>
      </AdminLabel>
      {recommendations.length ? <section className={styles.recommendationCard} aria-labelledby="write-recommendation-heading">
        <div className={styles.recommendationHeading}>
          <h2 id="write-recommendation-heading">추천 질문</h2><small>GEO 레이더 · 네이버 검색량 · 질문함 기준</small>
        </div>
        {visibleRecommendations.map((item) => <button key={item.id} type="button" className={styles.recommendationRow}
          data-kind={item.kind} aria-pressed={item.id === activeQuestion} onClick={() => pickQuestion(item)}>
          <span className={styles.recommendationTag}>{recommendationLabels[item.kind]}</span>
          <span className={styles.recommendationQuestion}>{item.question}</span>
          <span className={styles.recommendationReason}>
            <span>{item.reason}</span>{item.similar ? <span className={styles.similarColumn}>비슷한 칼럼 있음</span> : null}
          </span>
          {item.id === activeQuestion ? <span className={styles.recommendationSelected} aria-hidden="true">✓</span> : null}
        </button>)}
        <div className={styles.recommendationFooter}>
          <span>급함 = AI 미노출 · 인기 = 검색량 · 질문함 = 실제 환자 질문</span>
          {pageCount > 1 ? <button type="button" onClick={() => setRecommendationPage((current) => (current + 1) % pageCount)}>다른 추천 보기</button> : null}
        </div>
      </section> : <p className={styles.recommendationEmpty}>GEO 레이더에서 네이버 검색량을 가져오면 추천 질문이 나타납니다. <Link href={GEO_QUESTIONS_PATH}>질문 관리 →</Link></p>}
      {faqCandidates.length ? <section className={styles.relatedFaqCard} aria-labelledby="write-related-heading">
        <div className={styles.recommendationHeading}>
          <h2 id="write-related-heading">이 칼럼에서 같이 답하면 좋은 질문</h2>
          <small>체크한 것만 편집 화면 FAQ에 들어가요</small>
        </div>
        {faqCandidates.map((item) => <label key={item.id} className={styles.relatedFaqRow}>
          <input type="checkbox" name="faqQuestions" value={item.question} checked={checkedFaqs.includes(item.id)}
            onChange={(event) => {
              const checked = event.target.checked;
              setCheckedFaqs((current) => checked ? [...current, item.id] : current.filter((id) => id !== item.id));
            }} />
          <span className={styles.relatedFaqIntent}>{item.intent || "관련"}</span><span>{item.question}</span>
        </label>)}
      </section> : null}
      <fieldset className={styles.treatmentFields}>
        <legend>어떤 시술 이야기인가요? <small>여러 개 선택</small></legend>
        <div className={styles.choicesChips}>{featuredTreatments.map(chip)}</div>
        <details className={styles.treatmentMore} ref={moreTreatments} open={initialQuestion?.treatmentSlugs.some((slug) => !featuredTreatmentSlugs.includes(slug)) || undefined}>
          <summary><span aria-hidden="true">+</span> <u>시술 더 보기</u> <small>{otherTreatments.length}개</small></summary>
          <div className={styles.choicesChips}>{otherTreatments.map(chip)}</div>
        </details>
        {selected.map((slug) => <input key={slug} type="hidden" name="treatments" value={slug} />)}
        <div role="status">
          {selected.length ? <div className={styles.autoSettings}>
            <span>자동으로 정해져요 · <b>카테고리 {getCategory(defaults.categorySlug)?.name}</b> · <b>피부 고민 {concerns.find(({ key }) => key === defaults.concern)?.label}</b></span>
            <span>바꾸려면 편집 화면의 <b>발행 설정</b>에서 고치면 됩니다.</span>
          </div> : null}
        </div>
      </fieldset>
      <div className={styles.basicActions}>
        <small className={styles.addressPreview}>{host}/column/<strong>{nextNumber}</strong> 로 발행됩니다</small>
        <div>
          <AdminLink href="/admin/columns/new">취소</AdminLink>
          <AdminButton type="submit" variant="primary">편집 화면으로 →</AdminButton>
        </div>
      </div>
    </form>
  </div>;
}
