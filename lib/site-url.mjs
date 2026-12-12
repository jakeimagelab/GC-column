const defaultSiteUrl = "https://gloryclinic-column.vercel.app";

export function resolveSiteUrl(siteUrl, vercelProductionUrl) {
  for (const value of [siteUrl, vercelProductionUrl, defaultSiteUrl]) {
    const candidate = value?.trim();
    if (!candidate) continue;
    try {
      const url = new URL(candidate.includes("://") ? candidate : `https://${candidate}`);
      if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.origin;
    } catch {
      // An invalid override should not stop the site from starting.
    }
  }
  return defaultSiteUrl;
}
