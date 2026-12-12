"use client";

import { useState } from "react";
import Link from "next/link";
import { categories, treatments } from "@/content/treatments";
import { columnSlug } from "@/lib/adminColumns";
import { createColumn } from "@/app/admin/columnActions";
import { AdminButton, AdminCard, AdminInput, AdminLabel, AdminLink, Chip } from "@/app/admin/ui";
import styles from "./newColumn.module.css";

export function WriteInfo({ host, concerns, error }: {
  host: string;
  concerns: { key: string; label: string }[];
  error?: string;
}) {
  const [title, setTitle] = useState("");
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
      {error ? <p role="alert">{error === "input" ? "제목과 카테고리를 확인해 주세요." : "초안을 만들지 못했습니다."}</p> : null}
      <AdminLabel>
        <span>환자가 실제로 묻는 질문 <i aria-hidden="true">*</i></span>
        <AdminInput required name="title" maxLength={180} placeholder="세르프(XERF)와 써마지FLX의 차이, 누구에게 맞을까요?"
          value={title} onChange={(event) => setTitle(event.target.value)} />
        <span className={styles.titleHint}><span>예: &quot;울쎄라 300샷과 400샷, 효과 차이?&quot;</span><span>{Array.from(title).length}자</span></span>
      </AdminLabel>
      <fieldset>
        <legend>카테고리 <i aria-hidden="true">*</i></legend>
        <div className={styles.choicesChips}>{categories.map(({ slug, name }) => <Chip key={slug} type="radio" name="category" value={slug} required>{name}</Chip>)}</div>
      </fieldset>
      <fieldset>
        <legend>관련 시술 <small>여러 개 선택</small></legend>
        <div className={styles.choicesChips}>{treatments.map(({ slug, name }) => <Chip key={slug} name="treatments" value={slug}>{name}</Chip>)}</div>
      </fieldset>
      <fieldset>
        <legend>피부 고민 <small>칼럼 메인의 &quot;고민으로 찾기&quot;에 묶입니다</small></legend>
        <div className={styles.choicesChips}>{concerns.map(({ key, label }) => <Chip key={key} name="concerns" value={key}>{label}</Chip>)}</div>
      </fieldset>
      <AdminCard className={styles.addressPreview}>
        <span>칼럼 주소 (자동)</span>
        <p>{host}/column/<strong>{title.trim() ? columnSlug(title) : "…"}</strong></p>
      </AdminCard>
      <div className={styles.basicActions}>
        <AdminLink href="/admin/columns/new">취소</AdminLink>
        <AdminButton type="submit" variant="primary">편집 화면으로 →</AdminButton>
      </div>
    </form>
  </div>;
}
