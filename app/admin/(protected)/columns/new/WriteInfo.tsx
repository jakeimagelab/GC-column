"use client";

import { useState } from "react";
import Link from "next/link";
import { getCategory, getTreatment, treatments } from "@/content/treatments";
import { columnDefaults } from "@/lib/adminColumns";
import { createColumn } from "@/app/admin/columnActions";
import { AdminButton, AdminInput, AdminLabel, AdminLink, Chip } from "@/app/admin/ui";
import styles from "./newColumn.module.css";

const featuredSlugs = ["ulthera-prime", "thermage-flx", "xerf", "onda", "titanium", "shurink"];
const featuredTreatments = featuredSlugs.flatMap((slug) => getTreatment(slug) ?? []);
const otherTreatments = treatments.filter(({ slug }) => !featuredSlugs.includes(slug));

export function WriteInfo({ host, nextNumber, concerns, error }: {
  host: string;
  nextNumber: string;
  concerns: { key: string; label: string }[];
  error?: string;
}) {
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const defaults = columnDefaults(selected[0]);
  const chip = ({ slug, name }: (typeof treatments)[number]) => <Chip key={slug} checked={selected.includes(slug)} onChange={(event) => {
    const checked = event.currentTarget.checked;
    setSelected((current) => checked ? [...current, slug] : current.filter((item) => item !== slug));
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
        <AdminInput required name="title" maxLength={180} placeholder="세르프(XERF)와 써마지FLX의 차이, 누구에게 맞을까요?"
          value={title} onChange={(event) => setTitle(event.target.value)} />
        <span className={styles.titleHint}><span>예: &quot;울쎄라 300샷과 400샷, 효과 차이?&quot;</span><span>{Array.from(title).length}자</span></span>
      </AdminLabel>
      <fieldset className={styles.treatmentFields}>
        <legend>어떤 시술 이야기인가요? <small>여러 개 선택</small></legend>
        <div className={styles.choicesChips}>{featuredTreatments.map(chip)}</div>
        <details className={styles.treatmentMore}>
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
