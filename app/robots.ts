import type { MetadataRoute } from "next";
import { SITE_URL } from "@/content/site";
import { getSiteSettings } from "@/lib/siteSettings";
import { aiCrawlers } from "@/lib/siteSettingsModel";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { site, geo } = await getSiteSettings();
  if (site.searchAllowed === false) return { rules: { userAgent: "*", disallow: "/" } };

  const blocked = aiCrawlers.flatMap(({ key, agents }) => geo.bots?.[key] === false
    ? agents.map(userAgent => ({ userAgent, disallow: "/" })) : []);
  return {
    rules: [
      { userAgent: "*", disallow: [...new Set(["/api/", "/admin", ...geo.blockedPaths ?? []])] },
      ...blocked,
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
