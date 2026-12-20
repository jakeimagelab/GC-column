const defaultSiteUrl = "https://www.gloryclinic.kr";

export function resolveSiteUrl(siteUrl) {
  return (siteUrl ?? defaultSiteUrl).replace(/\/$/, "");
}

export function isProductionSiteHost(hostname) {
  return hostname === "www.gloryclinic.kr" || hostname === "gloryclinic.kr";
}
