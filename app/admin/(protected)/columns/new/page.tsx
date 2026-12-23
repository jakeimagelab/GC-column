import type { Metadata } from "next";
import Link from "next/link";
import { SITE_URL } from "@/content/site";
import { treatments } from "@/content/treatments";
import { getConcernItems } from "@/content/site-content-types";
import { concernKeys } from "@/lib/column-filters";
import { readSiteContent } from "@/lib/contentStore";
import { readAdminColumns, readNextColumnNumber, requireAdminPage } from "@/lib/adminColumnStore";
import { aiDraftConfig } from "@/lib/aiColumnDraft";
import { readRecommendations } from "@/lib/geo-radar/store";
import { changeColumnStatus } from "@/app/admin/columnActions";
import { AdminButton, AdminCard, AdminLink, PageHeader, StatusBadge } from "@/app/admin/ui";
import { AiDraftForm } from "./AiDraftForm";
import { FormatPreview } from "./FormatPreview";
import { WriteInfo } from "./WriteInfo";
import styles from "./newColumn.module.css";

export const metadata: Metadata = { title: "새 칼럼 쓰기" };
export const maxDuration = 180;

const path = "/admin/columns/new";
const steps = [
  ["핵심 내용 입력", "질문 · 시술 · 메모"],
  ["AI 초안", "기본 포맷에 맞춰 제목·요약·섹션·FAQ"],
  ["자동 표시", "의료 내용은 원장 확인, 과장 표현은 광고 검토"],
  ["원장 검토", "편집 화면에서 클릭해 바로 수정"],
  ["발행", "체크리스트 통과 후 바로 게시"],
];

export default async function NewColumn({ searchParams }: {
  searchParams: Promise<{ start?: string; error?: string; geo?: string }>;
}) {
  const [{ client }, params] = await Promise.all([requireAdminPage(), searchParams]);

  if (params.start === "duplicate") {
    const columns = await readAdminColumns(client);
    return <div className={styles.page} data-admin-compact>
      <PageHeader title="복제할 칼럼 고르기" actions={<AdminLink href={path} variant="ghost">← 새 칼럼 쓰기</AdminLink>} />
      <AdminCard>
        {columns.length ? <ul className={styles.choices}>{columns.map((row) => <li key={row.id}>
          <span>{row.title}</span>
          <form action={changeColumnStatus.bind(null, row.id, row.updated_at, "duplicate")}>
            <AdminButton type="submit">복제</AdminButton>
          </form>
        </li>)}</ul> : <p>복제할 칼럼이 없습니다.</p>}
      </AdminCard>
    </div>;
  }

  if (params.start === "format" || params.error) {
    const [siteContent, number, questions] = await Promise.all([
      readSiteContent(), readNextColumnNumber(client),
      readRecommendations(client, params.geo).catch(() => ({ recommendations: [], related: [], initialQuestion: undefined })),
    ]);
    const concerns = getConcernItems(siteContent);
    return <WriteInfo key={params.geo ?? "new"} host={new URL(SITE_URL).host} nextNumber={number.toString()} error={params.error}
      concerns={concernKeys.map((key, index) => ({ key, label: concerns[index]?.name ?? key }))}
      recommendations={questions.recommendations} relatedQuestions={questions.related} initialQuestion={questions.initialQuestion} />;
  }

  const aiAvailable = Boolean(aiDraftConfig().key);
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
        <FormatPreview />
        <AdminLink variant="primary" href={`${path}?start=format`}>이 포맷으로 쓰기 →</AdminLink>
      </AdminCard>
      <AdminCard className={styles.method}>
        <div className={styles.methodLabel}><span className={styles.label}>Draft with AI</span><StatusBadge status="draft">AI 초안</StatusBadge></div>
        <h2>핵심 내용만 주면 AI가 초안 작성</h2>
        <p>원장님이 메모처럼 적은 내용을 기본 포맷에 맞춰 칼럼 초안으로 만듭니다.</p>
        <AiDraftForm available={aiAvailable} choices={treatments.map((item) => ({ slug: item.slug, name: item.menuName ?? item.name }))} />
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
