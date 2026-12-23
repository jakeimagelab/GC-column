import type { Metadata } from "next";
import type { ReactNode } from "react";
import { isAdminPreview } from "@/lib/adminPreview";
import { getSiteSettings } from "@/lib/siteSettings";
import { columnMyeongjo } from "@/app/fonts";
import { PublicationProvider } from "./PublicationFeedback";
import styles from "./admin.module.css";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { default: "글로리의원 관리자", template: "%s | 글로리의원 관리자" },
    robots: { index: false, follow: false },
  };
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { site } = await getSiteSettings();
  return <div className={`${styles.admin} ${columnMyeongjo.variable}`} data-admin-root>
    {isAdminPreview() || site.searchAllowed === false ? <div className={`${styles.previewBanner} ${site.searchAllowed === false ? styles.visibilityBanner : ""}`}>
      {site.searchAllowed === false ? "검색 노출이 꺼져 있습니다" : "미리보기 모드"}
    </div> : null}
    <PublicationProvider>{children}</PublicationProvider>
  </div>;
}
