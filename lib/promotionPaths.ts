import { SITE_URL } from "@/content/site";

export function validPromotionSlug(value: string) {
  return value.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

export function promotionSlugFromLink(link: string | null) {
  if (!link) return null;
  try {
    const url = new URL(link, SITE_URL);
    if (url.host !== new URL(SITE_URL).host) return null;
    const match = /^\/promotion\/([a-z0-9-]+)\/?$/.exec(url.pathname);
    return match && validPromotionSlug(match[1]) ? match[1] : null;
  } catch {
    return null;
  }
}
