import type { Metadata } from "next";
import Link from "next/link";
import { categories, getCategory } from "@/content/treatments";
import { readAdminColumns, requireAdminPage } from "@/lib/adminColumnStore";
import { previewGa4 } from "@/lib/adminPreviewData";
import { getGa4Report } from "@/lib/ga4";
import { changeColumnStatus } from "@/app/admin/columnActions";
import { PublicationToast, PublishedColumnBadge } from "@/app/admin/PublicationFeedback";
import { ArchiveButton, ShowMoreRows, SubmitOnChangeSelect } from "@/app/admin/columnControls";
import { AdminInput, AdminLink, PageHeader, SegmentTabs, StatusBadge, adminStyles } from "@/app/admin/ui";
import styles from "./columns.module.css";

export const metadata: Metadata = { title: "칼럼" };
const tabs = [
  { key: "all", label: "전체" },
  { key: "published", label: "발행" },
  { key: "draft", label: "임시저장" },
] as const;

const seoulYear = (date: Date) => new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Seoul" }).format(date);
// "12. 22." for this year (30-admin-ghost-03); older rows keep the year.
function listDate(date: string) {
  const value = new Date(date);
  const sameYear = seoulYear(value) === seoulYear(new Date());
  return new Intl.DateTimeFormat("ko-KR", sameYear ? { month: "numeric", day: "numeric", timeZone: "Asia/Seoul" }
    : { dateStyle: "medium", timeZone: "Asia/Seoul" }).format(value);
}
const VISIBLE_ROWS = 8;

export default async function AdminColumns({ searchParams }: {
  searchParams: Promise<{ q?: string; category?: string; status?: string; error?: string; example?: string }>;
}) {
  const { client } = await requireAdminPage();
  const [params, rows, report] = await Promise.all([searchParams, readAdminColumns(client), client ? getGa4Report("30d") : previewGa4("30d")]);
  const samplePublication = !client && params.example === "published" ? rows.find((row) => row.status === "published") : undefined;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const category = categories.find((item) => item.slug === params.category)?.slug ?? "";
  const tab = tabs.find((item) => item.key === params.status)?.key ?? "all";
  const viewsBySlug = new Map(report.data?.columnViews.map(({ slug, views }) => [slug, views]));
  const viewPeriod = report.status === "error" && report.data
    ? `GA4 마지막 집계 ${report.data.dateRange.startDate} ~ ${report.data.dateRange.endDate}` : "GA4 최근 30일";
  const matches = rows.filter((row) => (!category || row.category_slug === category)
    && row.title.toLocaleLowerCase("ko").includes(q.toLocaleLowerCase("ko")));
  const visible = matches.filter((row) => tab === "all" || row.status === tab);
  const message = params.error === "conflict" ? "다른 곳에서 수정된 칼럼입니다. 최신 목록을 불러왔습니다."
    : params.error ? "칼럼을 변경하지 못했습니다." : null;

  return (
    <>
      <PageHeader title="칼럼" actions={<AdminLink href="/admin/columns/new" variant="primary">+ 새 칼럼 쓰기</AdminLink>} />
      {message ? <p className={adminStyles.notice} role="status">{message}</p> : null}
      <div className={styles.controls}>
        <SegmentTabs plain aria-label="칼럼 상태" className={styles.tabs}>
          {tabs.map(({ key, label }) => {
            const query = new URLSearchParams();
            if (q) query.set("q", q);
            if (category) query.set("category", category);
            if (key !== "all") query.set("status", key);
            const href = query.size ? `/admin/columns?${query}` : "/admin/columns";
            return <Link href={href} aria-current={key === tab ? "page" : undefined} key={key}>{label}<span>{key === "all" ? matches.length : matches.filter((row) => row.status === key).length}</span></Link>;
          })}
        </SegmentTabs>
        <form className={styles.filters} action="/admin/columns" role="search">
          <input type="hidden" name="status" value={tab} />
          <AdminInput type="search" name="q" defaultValue={q} placeholder="칼럼 제목 검색" aria-label="칼럼 제목 검색" className={styles.search} />
          <SubmitOnChangeSelect name="category" defaultValue={category} aria-label="카테고리" className={`${adminStyles.input} ${styles.category}`}>
            <option value="">전체 카테고리</option>
            {categories.map((item) => <option value={item.slug} key={item.slug}>{item.name}</option>)}
          </SubmitOnChangeSelect>
          <button type="submit" className="srOnly">검색</button>
        </form>
      </div>
      {visible.length ? <ShowMoreRows total={visible.length} visible={VISIBLE_ROWS} className={styles.list} buttonClassName={styles.more}>
        {visible.map((row) => {
          const views = report.data ? viewsBySlug.get(row.slug) ?? 0 : null;
          return <div className={styles.row} key={row.id}>
            <div className={styles.title}>
              <Link className={styles.rowLink} href={`/admin/columns/${row.id}/edit`}>{row.title || "제목 없음"}</Link>
              <PublishedColumnBadge id={row.id} example={samplePublication?.id === row.id} />
            </div>
            <span className={styles.hint}>{getCategory(row.category_slug)?.name ?? row.category_slug}</span>
            <span><StatusBadge status={row.status === "published" ? "published" : "draft"}>{row.status === "published" ? "발행" : "임시저장"}</StatusBadge></span>
            <time className={styles.hint} dateTime={row.updated_at}>{listDate(row.updated_at)}</time>
            <span className={styles.hint} title={viewPeriod}>{views === null ? null : <>{views.toLocaleString("ko-KR")} 조회</>}</span>
            <div className={styles.actions}>
              <AdminLink href={`/admin/columns/${row.id}/edit`} size="sm" className={styles.edit} tabIndex={-1}>수정</AdminLink>
              <details className={styles.rowMenu}>
                <summary aria-label={`${row.title} 더보기`}>···</summary>
                <div className={adminStyles.menu}>
                  <Link href={`/admin/columns/${row.id}/preview`}>미리보기</Link>
                  <form action={changeColumnStatus.bind(null, row.id, row.updated_at, "duplicate")}><button type="submit">복제</button></form>
                  {row.status === "published" ? <form action={changeColumnStatus.bind(null, row.id, row.updated_at, "unpublish")}><button type="submit">발행 취소</button></form> : null}
                  <hr />
                  <form action={changeColumnStatus.bind(null, row.id, row.updated_at, "archive")}><ArchiveButton className={adminStyles.menuDanger} /></form>
                </div>
              </details>
            </div>
          </div>;
        })}
      </ShowMoreRows> : <p className={styles.empty}>해당하는 칼럼이 없습니다.</p>}
      {samplePublication ? <PublicationToast href={`/column/${encodeURIComponent(samplePublication.slug)}`} /> : null}
    </>
  );
}
