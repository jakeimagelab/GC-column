import type { Metadata } from "next";
import Link from "next/link";
import { categories, getCategory } from "@/content/treatments";
import { readAdminColumns, requireAdminPage } from "@/lib/adminColumnStore";
import { previewGa4 } from "@/lib/adminPreviewData";
import { getGa4Report } from "@/lib/ga4";
import { changeColumnStatus } from "@/app/admin/columnActions";
import { PublicationToast, PublishedColumnBadge } from "@/app/admin/PublicationFeedback";
import { ArchiveButton } from "@/app/admin/columnControls";
import styles from "@/app/admin/columnEditor.module.css";
import { AdminButton, AdminInput, AdminLabel, AdminLink, AdminSelect, AdminTable, PageHeader, SegmentTabs, StatusBadge } from "@/app/admin/ui";

export const metadata: Metadata = { title: "칼럼" };
const tabs = [
  { key: "all", label: "전체" },
  { key: "published", label: "발행" },
  { key: "draft", label: "임시저장" },
] as const;

function listDate(date: string) {
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" }).format(new Date(date));
}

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
      {message ? <p className={styles.notice} role="status">{message}</p> : null}
      <div className={styles.listControls}>
        <SegmentTabs aria-label="칼럼 상태">
          {tabs.map(({ key, label }) => {
            const query = new URLSearchParams();
            if (q) query.set("q", q);
            if (category) query.set("category", category);
            if (key !== "all") query.set("status", key);
            const href = query.size ? `/admin/columns?${query}` : "/admin/columns";
            return <Link href={href} aria-current={key === tab ? "page" : undefined} key={key}>{label} <span>{key === "all" ? matches.length : matches.filter((row) => row.status === key).length}</span></Link>;
          })}
        </SegmentTabs>
        <form className={styles.columnFilters} action="/admin/columns">
          <input type="hidden" name="status" value={tab} />
          <AdminLabel>제목 검색<AdminInput type="search" name="q" defaultValue={q} placeholder="칼럼 제목" /></AdminLabel>
          <AdminLabel>카테고리<AdminSelect name="category" defaultValue={category}>
            <option value="">전체 카테고리</option>
            {categories.map((item) => <option value={item.slug} key={item.slug}>{item.name}</option>)}
          </AdminSelect></AdminLabel>
          <AdminButton type="submit">검색</AdminButton>
        </form>
      </div>
      <AdminTable className={styles.columnTable}>
          <thead><tr><th scope="col">제목</th><th scope="col">카테고리</th><th scope="col">상태</th><th scope="col">수정일</th><th scope="col" title={viewPeriod}>조회 <span className="srOnly">{viewPeriod}</span></th><th scope="col"><span className="srOnly">관리</span></th></tr></thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.id}>
                <th scope="row"><Link className={styles.rowLink} href={`/admin/columns/${row.id}/edit`}>{row.title || "제목 없음"}</Link><PublishedColumnBadge id={row.id} example={samplePublication?.id === row.id} /></th>
                <td>{getCategory(row.category_slug)?.name ?? row.category_slug}</td>
                <td><StatusBadge status={row.status === "published" ? "published" : "draft"}>{row.status === "published" ? "발행" : "임시저장"}</StatusBadge></td>
                <td><time dateTime={row.updated_at}>{listDate(row.updated_at)}</time></td>
                <td>{report.data ? (viewsBySlug.get(row.slug) ?? 0).toLocaleString("ko-KR") : "—"}</td>
                <td><details className={styles.rowMenu}>
                  <summary aria-label={`${row.title} 더보기`}>더보기</summary>
                  <div>
                    <Link href={`/admin/columns/${row.id}/preview`}>미리보기</Link>
                    <form action={changeColumnStatus.bind(null, row.id, row.updated_at, "duplicate")}><button type="submit">복제</button></form>
                    {row.status === "published" ? <form action={changeColumnStatus.bind(null, row.id, row.updated_at, "unpublish")}><button type="submit">발행 취소</button></form> : null}
                    <form action={changeColumnStatus.bind(null, row.id, row.updated_at, "archive")}><ArchiveButton /></form>
                  </div>
                </details></td>
              </tr>
            ))}
            {visible.length ? null : <tr><td colSpan={6} className={styles.empty}>해당하는 칼럼이 없습니다.</td></tr>}
          </tbody>
      </AdminTable>
      {samplePublication ? <PublicationToast href={`/column/${encodeURIComponent(samplePublication.slug)}`} /> : null}
    </>
  );
}
