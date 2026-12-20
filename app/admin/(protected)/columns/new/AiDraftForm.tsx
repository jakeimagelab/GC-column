"use client";

import { useActionState, useState } from "react";
import { createAiDraft } from "@/app/admin/columnActions";
import { AdminButton, AdminInput, AdminLabel, AdminTextarea, Chip } from "@/app/admin/ui";
import styles from "./newColumn.module.css";

type Choice = { slug: string; name: string };
const featuredSlugs = ["xerf", "thermage-flx", "ulthera-prime"];

export function AiDraftForm({ choices, available }: { choices: Choice[]; available: boolean }) {
  const [result, formAction, pending] = useActionState(createAiDraft, { message: "" });
  const [question, setQuestion] = useState("");
  const [notes, setNotes] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const featured = featuredSlugs.flatMap((slug) => choices.find((choice) => choice.slug === slug) ?? []);
  const other = choices.filter((choice) => !featuredSlugs.includes(choice.slug));

  function chip(choice: Choice) {
    return <Chip key={choice.slug} name="treatments" value={choice.slug} checked={selected.includes(choice.slug)}
      onChange={(event) => {
        const checked = event.currentTarget.checked;
        setSelected((current) => checked ? [...current, choice.slug] : current.filter((slug) => slug !== choice.slug));
      }}>{choice.name}</Chip>;
  }

  return <form action={formAction} aria-busy={pending}>
    <fieldset className={styles.aiFields} disabled={pending || !available}>
      <AdminLabel>환자가 실제로 묻는 질문 (제목이 됩니다)
        <AdminInput type="text" name="question" value={question} required maxLength={179} onChange={(event) => setQuestion(event.target.value)}
          placeholder="세르프랑 써마지, 뭐가 다르고 저한테는 뭐가 맞아요?" />
      </AdminLabel>
      <fieldset className={styles.aiTreatmentFields}>
        <legend>대표 시술</legend>
        <div className={styles.aiChips}>{featured.map(chip)}</div>
        <details className={styles.aiMore}>
          <summary>시술 더 보기{selected.length ? ` · ${selected.length}개 선택` : ""}</summary>
          <div className={styles.aiChips}>{other.map(chip)}</div>
        </details>
      </fieldset>
      <AdminLabel>핵심 내용 (한 줄씩, 짧게)
        <AdminTextarea name="notes" value={notes} maxLength={4000} rows={3} onChange={(event) => setNotes(event.target.value)}
          placeholder="시술 비교 · 환자 고민 · 확인할 사항" />
      </AdminLabel>
      <div className={styles.aiActions}>
        <AdminButton disabled>음성 메모 올리기 <small>준비 중</small></AdminButton>
        <AdminButton disabled>기존 블로그 글 가져오기 <small>준비 중</small></AdminButton>
        <AdminButton type="submit" variant="primary" disabled={!available}>{pending ? "초안 작성 중…" : "초안 만들기"}</AdminButton>
      </div>
    </fieldset>
    {!available ? <p className={styles.aiFeedback}>API 키 연결 후 사용 가능</p> : null}
    {pending ? <p role="status" className={styles.aiFeedback}>초안을 작성하고 있습니다. 약 20~40초 걸릴 수 있습니다.</p> : null}
    {!pending && result.message ? <p role="alert" className={`${styles.aiFeedback} ${styles.aiError}`}>{result.message}</p> : null}
  </form>;
}
