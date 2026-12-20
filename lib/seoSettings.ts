import "server-only";

import { cache } from "react";
import type { Metadata } from "next";
import type { SiteContent } from "@/content/site-content-types";
import { getText } from "@/content/site-content-types";
import { buildMetadata, DEFAULT_TITLE_SUFFIX, type MetadataInput } from "./seo";
import { getSiteSettings } from "./siteSettings";
import { approvedSetting, faviconSizes, type Connection, type SiteBasics } from "./siteSettingsModel";

export function connectionCode(connection?: Connection, fallback?: string) {
  return connection ? (connection.enabled ? connection.code : undefined) : fallback || undefined;
}

export function siteIcons(site: SiteBasics): Metadata["icons"] {
  const icon = faviconSizes.filter(size => Boolean(site.favicons?.[size])).map(size => ({
    url: site.favicons![size]!, type: "image/png", sizes: `${size}x${size}`,
  }));
  if (icon.length) {
    const apple = icon.find(entry => entry.sizes === "180x180");
    return { icon, apple };
  }
  return site.favicon ? { icon: { url: site.favicon, type: "image/png" } } : undefined;
}

export const getSeoSettings = cache(async () => {
  const { site } = await getSiteSettings();
  return {
    titleSuffix: approvedSetting(site.name) || DEFAULT_TITLE_SUFFIX,
    defaultOgImage: site.shareImage,
    defaultDescription: approvedSetting(site.description),
    searchAllowed: site.searchAllowed !== false,
  };
});

export function getSeoDefaults(content: SiteContent) {
  return {
    google: process.env.GOOGLE_SITE_VERIFICATION?.trim() || getText(content, "seo.verification.google").trim(),
    naver: process.env.NAVER_SITE_VERIFICATION?.trim() || getText(content, "seo.verification.naver").trim(),
    bing: process.env.BING_SITE_VERIFICATION?.trim() || getText(content, "seo.verification.bing").trim(),
    ga4: process.env.NEXT_PUBLIC_GA_ID?.trim(),
  };
}

export async function buildPublicMetadata(content: SiteContent, input: MetadataInput) {
  return buildMetadata(content, input, await getSeoSettings());
}
