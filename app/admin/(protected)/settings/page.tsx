import type { Metadata } from "next";
import Link from "next/link";
import { SITE_URL } from "@/content/site";
import { getText } from "@/content/site-content-types";
import { categories, getTreatment } from "@/content/treatments";
import { readAdminColumn, readAdminColumns, requireAdminPage } from "@/lib/adminColumnStore";
import { readSiteContent } from "@/lib/contentStore";
import { automaticColumnSeo, publicText } from "@/lib/seo";
import { getSeoDefaults, getSeoSettings } from "@/lib/seoSettings";
import { clinicHours } from "@/lib/site-info";
import { DEFAULT_SITE_NAME, getSiteSettings, readGeoProfile } from "@/lib/siteSettings";
import { AdminCard, PageHeader, SegmentTabs } from "@/app/admin/ui";
import { ColumnChooser, ColumnSeoForm, RedirectManager } from "./seoForms";
import { BasicSettings, GeoSettingsForm, SearchSettingsForm } from "./SettingsFields";
import styles from "./settings.module.css";

export const metadata: Metadata = { title: "사이트 설정" };
const tabs = [["basic", "기본 정보"], ["search", "검색·분석 연결"], ["geo", "AI 검색(GEO)"], ["column", "칼럼별 SEO"]] as const;
const logDate = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Seoul" });
const logState: Record<string, string> = { success: "성공", failed: "실패", pending: "대기 중", skipped: "건너뜀" };
const days = ["월요일", "화요일", "수요일", "목요일", "금요일", "토요일", "일요일"];

export default async function SiteSettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string; id?: string }> }) {
  const [{ client }, params, settings, seo, content] = await Promise.all([requireAdminPage(), searchParams, getSiteSettings(), getSeoSettings(), readSiteContent()]);
  const tab = tabs.find(([key]) => params.tab === key)?.[0] ?? "basic";

  async function columnTab() {
    const rows = await readAdminColumns(client).catch(() => null);
    if (!rows) return <p role="alert">칼럼 목록을 불러오지 못했습니다.</p>;
    const columns = rows.map(({ id, title, status }) => ({ id, title, status }));

    const active = columns.find((column) => column.id === params.id) ?? columns[0];
    const record = active ? await readAdminColumn(client, active.id) : null;
    if (!active || !record) return <AdminCard>SEO를 설정할 칼럼이 없습니다. <Link href="/admin/columns/new">새 칼럼 쓰기</Link></AdminCard>;
    const { row } = record;
    const column = row.data;
    const treatmentLabels = column.treatmentSlugs.flatMap((slug) => getTreatment(slug)?.name ?? []);
    const faqCount = column.faqs.filter(({ q, a, needsReview }) => !needsReview && publicText(q) && publicText(a)).length;

    return <>
      <ColumnSeoForm key={row.id} chooser={<ColumnChooser columns={columns} active={active} />}
        id={row.id} version={row.updated_at} everPublished={Boolean(row.published_at)} slug={row.slug}
        automatic={{ ...automaticColumnSeo(column, seo.titleSuffix), description: seo.defaultDescription || automaticColumnSeo(column).description }}
        seo={{ title: column.metaTitle, description: column.metaDescription, keywords: column.keywords, image: column.ogImage, alt: column.ogImageAlt }}
        defaultImage={column.heroImage || seo.defaultOgImage || `/column/${row.slug}/opengraph-image`}
        details={[
          { label: "FAQ", value: faqCount ? `${faqCount}개` : "" },
          { label: "작성자", value: publicText(column.author) ?? "" },
          { label: "감수일", value: column.reviewedAtNeedsReview ? "" : column.reviewedAt ?? "" },
          { label: "관련 시술", value: treatmentLabels.join(" · ") },
        ]}
        siteUrl={SITE_URL}
      />
    </>;
  }

  async function searchTab() {
    const defaults = getSeoDefaults(content);
    const providers = { ...settings.search };
    for (const key of ["google", "naver", "bing", "ga4"] as const) {
      if (!providers[key] && defaults[key]) providers[key] = { code: defaults[key]!, enabled: true };
    }
    const [last, redirects] = client ? await Promise.all([
      client.from("indexing_log").select("status,requested_at").eq("kind", "indexnow").order("requested_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle<{ status: string; requested_at: string }>(),
      client.from("redirects").select("from_path,to_path").order("created_at", { ascending: false }),
    ]) : [{ data: null }, { data: [], error: null }];
    const lastRequest = last.data ? `마지막 요청 ${logDate.format(new Date(last.data.requested_at))} · ${logState[last.data.status] || last.data.status}` : undefined;
    return <><SearchSettingsForm providers={providers} indexNow={!client || Boolean(process.env.INDEXNOW_KEY?.trim())} siteUrl={SITE_URL}
      lastRequest={client ? lastRequest : "마지막 요청 12. 12. 21:52 · 성공"} />
      <details className={styles.redirects}><summary>이전 주소 연결</summary>
        <RedirectManager redirects={redirects.data ?? []} unavailable={Boolean(redirects.error)} />
      </details>
    </>;
  }

  const site = {
    ...settings.site,
    links: { naverBooking: getText(content, "common.quick.reserveUrl"), ...settings.site.links },
  };
  const panel = tab === "basic" ? <BasicSettings site={site} fallbackName={DEFAULT_SITE_NAME} hostname={new URL(SITE_URL).host} />
    : tab === "search" ? await searchTab()
    : tab === "geo" ? <GeoSettingsForm geo={settings.geo} profile={readGeoProfile(content, settings.geo)}
      hours={clinicHours.map(([day], index) => ({ day, label: days[index], value: settings.geo.hours?.[day] ?? getText(content, `clinic.hours.${day}`) }))}
      treatments={categories.map(({ name }) => name)} />
    : await columnTab();

  return <div className={styles.settingsPage} data-admin-settings>
    <PageHeader eyebrow="사이트 운영" title="사이트 설정">
      <p>사이트 이름·아이콘, 검색엔진 연결, AI 검색 노출을 여기서 관리합니다.</p>
    </PageHeader>
    <SegmentTabs className={styles.tabs} aria-label="사이트 설정">
      {tabs.map(([key, label]) => <Link href={`/admin/settings?tab=${key}`} aria-current={tab === key ? "page" : undefined} key={key}>{label}</Link>)}
    </SegmentTabs>
    <div className={styles.panel} key={tab}>{panel}</div>
  </div>;
}
