import type { Metadata } from "next";
import Link from "next/link";
import { SITE_URL } from "@/content/site";
import { getConcernItems } from "@/content/site-content-types";
import { concernKeys } from "@/lib/column-filters";
import { readSiteContent } from "@/lib/contentStore";
import { readAdminColumns, requireAdminPage } from "@/lib/adminColumnStore";
import { changeColumnStatus } from "@/app/admin/columnActions";
import { AdminButton, AdminCard, AdminInput, AdminLabel, AdminLink, AdminTextarea, PageHeader, StatusBadge } from "@/app/admin/ui";
import { WriteInfo } from "./WriteInfo";
import styles from "./newColumn.module.css";

export const metadata: Metadata = { title: "새 칼럼 쓰기" };

const path = "/admin/columns/new";
const formatSections = [
  "히어로 · 질문형 제목", "핵심 요약 3줄 + 30초 영상", "짧은 답 · 결론 먼저",
  "01 질문 섹션", "02 질문 섹션", "03 질문 섹션", "04 질문 섹션", "함께 읽을 글 · 자주 묻는 질문 · 작성자",
];
const steps = [
  ["핵심 내용 입력", "질문 · 시술 · 메모, 음성도 가능"],
  ["AI 초안", "기본 포맷에 맞춰 제목·요약·섹션·FAQ"],
  ["자동 표시", "의료 내용은 원장 확인, 과장 표현은 광고 검토"],
  ["원장 검토", "편집 화면에서 클릭해 바로 수정"],
  ["발행", "체크리스트 통과 후 바로 게시"],
];

export default async function NewColumn({ searchParams }: {
  searchParams: Promise<{ start?: string; error?: string }>;
}) {
  const [{ client }, params] = await Promise.all([requireAdminPage(), searchParams]);

  if (params.start === "duplicate") {
    const columns = await readAdminColumns(client);
    return <div className={styles.page} data-admin-compact>
      <PageHeader title="복제할 칼럼 고르기" actions={<AdminLink href={path} variant="ghost">← 새 칼럼 쓰기</AdminLink>} />
      <AdminCard>
        {columns.length ? <ul className={styles.choices}>{columns.map((row) => <li key={row.id}>
          <span>{row.title}</span>
          {client ? <form action={changeColumnStatus.bind(null, row.id, row.updated_at, "duplicate")}>
            <AdminButton type="submit">복제</AdminButton>
          </form> : <AdminLink href={`/admin/columns/${row.id}/edit`}>샘플 열기</AdminLink>}
        </li>)}</ul> : <p>복제할 칼럼이 없습니다.</p>}
      </AdminCard>
    </div>;
  }

  if (params.start === "format" || params.error) {
    const concerns = getConcernItems(await readSiteContent());
    return <WriteInfo host={new URL(SITE_URL).host} error={params.error}
      concerns={concernKeys.map((key, index) => ({ key, label: concerns[index]?.name ?? key }))} />;
  }

  return <div className={styles.page} data-admin-compact>
    <PageHeader className={styles.heading} eyebrow={<span className={styles.label}>New column</span>}
      title="새 칼럼, 어떻게 시작할까요?" actions={<Link href="/admin/columns" className={styles.back}>← 칼럼 목록</Link>}>
      <p>어느 방법으로 시작해도 같은 편집 화면에서 이어서 고칩니다.</p>
    </PageHeader>
    <div className={styles.methods}>
      <AdminCard className={`${styles.method} ${styles.recommended}`}>
        <div className={styles.methodLabel}><span className={styles.label}>Start from format</span><StatusBadge status="scheduled">기본 · 추천</StatusBadge></div>
        <h2>기본 칼럼 포맷으로 시작</h2>
        <p>검색과 AI 답변에 맞춘 글로리 칼럼 구조가 빈칸으로 미리 깔려 있습니다.</p>
        <div className={styles.format} aria-label="칼럼 포맷 미리보기">
          {formatSections.map((slot) =>
            <div key={slot}>{slot}<span /></div>
          )}
        </div>
        <AdminLink variant="primary" href={`${path}?start=format`}>이 포맷으로 쓰기 →</AdminLink>
      </AdminCard>
      <AdminCard className={styles.method}>
        <div className={styles.methodLabel}><span className={styles.label}>Draft with AI</span><StatusBadge status="draft">다음 단계</StatusBadge></div>
        <h2>핵심 내용만 주면 AI가 초안 작성</h2>
        <p>원장님이 메모처럼 적거나 녹음한 내용을 기본 포맷에 맞춰 칼럼 초안으로 만듭니다.</p>
        <fieldset className={styles.aiFields} disabled>
          <AdminLabel>환자가 실제로 묻는 질문 (제목이 됩니다)<AdminInput value="세르프랑 써마지, 뭐가 다르고 저한테는 뭐가 맞아요?" readOnly /></AdminLabel>
          <div><span>대표 시술</span><div className={styles.aiChips}>{["세르프", "써마지FLX", "울쎄라피프라임", "＋ 추가"].map((label) => <span key={label}>{label}</span>)}</div></div>
          <AdminLabel>핵심 내용 (한 줄씩, 짧게)<AdminTextarea rows={2} placeholder="시술 비교 · 환자 고민 · 확인할 사항" readOnly /></AdminLabel>
          <div className={styles.aiActions}>
            <AdminButton>음성 메모 올리기</AdminButton>
            <AdminButton>기존 블로그 글 가져오기</AdminButton>
            <AdminButton variant="primary">초안 만들기</AdminButton>
          </div>
        </fieldset>
        <p className={styles.aiHint}>AI가 넣은 의료 내용은 원장 확인을 거쳐 발행합니다.</p>
      </AdminCard>
    </div>
    <AdminCard className={styles.duplicate}>
      <div><h2>기존 칼럼 복제해서 시작</h2><p>비슷한 주제의 글 구조와 디자인을 그대로 가져옵니다.</p></div>
      <AdminLink href={`${path}?start=duplicate`}>칼럼 고르기 →</AdminLink>
    </AdminCard>
    <section className={styles.process} aria-label="칼럼 발행 과정">
      <span className={styles.label}>How a draft becomes a column</span>
      <ol>{steps.map(([title, description], i) => <li key={title}>
        <span className={styles.label}>STEP 0{i + 1}</span><h3>{title}</h3><p>{description}</p>
      </li>)}</ol>
    </section>
  </div>;
}
