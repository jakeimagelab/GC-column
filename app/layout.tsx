import { Suspense } from "react";
import { ColumnTransitionOverlay } from "@/components/ColumnTransitionOverlay";
import { ScrollWorldJourney } from "@/components/motion/ScrollWorldJourney";
import type { Metadata } from "next";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { ContentBoardPreviewBridge } from "@/components/ContentBoardPreviewBridge";
import { ScrollToTopButton } from "@/components/ScrollToTopButton";
import { COLUMN_TRANSITION_ENABLED, SCROLL_WORLD_ENABLED } from "@/lib/motion";
import { readSiteContent } from "@/lib/contentStore";
import { connectionCode, getSeoDefaults, siteIcons } from "@/lib/seoSettings";
import { DEFAULT_SITE_NAME, getSiteSettings } from "@/lib/siteSettings";
import { approvedSetting } from "@/lib/siteSettingsModel";
import { getText } from "@/content/site-content-types";
import { SITE_URL } from "@/content/site";
import { cormorantGaramond, logoTinos, montserrat, nanumPenScript, notoSansKr, notoSerifKr } from "./fonts";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const [content, { site, search }] = await Promise.all([readSiteContent(), getSiteSettings()]);
  const defaults = getSeoDefaults(content);
  const google = connectionCode(search.google, defaults.google);
  const naver = connectionCode(search.naver, defaults.naver);
  const bing = connectionCode(search.bing, defaults.bing);
  const daum = connectionCode(search.daum);
  const name = approvedSetting(site.name) || DEFAULT_SITE_NAME;
  const icons = siteIcons(site);
  const index = process.env.NODE_ENV !== "development" && site.searchAllowed !== false;
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: name, template: "%s" },
    description: approvedSetting(site.description) || getText(content, "seo.home.description"),
    ...(icons ? { icons } : {}),
    alternates: { types: { "application/rss+xml": `${SITE_URL}/rss.xml` } },
    verification: {
      google: google || undefined,
      other: { ...(naver && { "naver-site-verification": naver }), ...(bing && { "msvalidate.01": bing }), ...(daum && { "daum-site-verification": daum }) },
    },
    robots: { index, follow: index },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { search } = await getSiteSettings();
  const gaId = connectionCode(search.ga4, process.env.NEXT_PUBLIC_GA_ID?.trim());
  const naverId = connectionCode(search.naverAnalytics);
  const metaId = connectionCode(search.metaPixel);
  return (
    <html lang="ko" className={`${notoSansKr.variable} ${montserrat.variable} ${nanumPenScript.variable} ${notoSerifKr.variable} ${cormorantGaramond.variable} ${logoTinos.variable}`}>
      <body>
        {children}
        {COLUMN_TRANSITION_ENABLED && <Suspense fallback={null}><ColumnTransitionOverlay /></Suspense>}
        {SCROLL_WORLD_ENABLED && <ScrollWorldJourney />}
        <ScrollToTopButton />
        {process.env.NODE_ENV === "development" ? <ContentBoardPreviewBridge /> : null}
        {gaId || naverId || metaId ? <SiteAnalytics gaId={gaId} naverId={naverId} metaId={metaId} /> : null}
      </body>
    </html>
  );
}
