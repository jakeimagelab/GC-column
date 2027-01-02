import { SITE_URL } from "./site";
import { isProductionSiteHost } from "./site-url.mjs";

// The promo page's own address. NEXT_PUBLIC_PROMO_URL is the only place it is
// written: with no (or a broken) value the page simply opens at /promo.
function resolvePromoUrl(value?: string) {
  try {
    const url = new URL(value?.trim() ?? "");
    // The clinic site itself can never be the promo host: "/" is its home page.
    return /^https?:$/.test(url.protocol) && !isProductionSiteHost(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

const promoUrl = resolvePromoUrl(process.env.NEXT_PUBLIC_PROMO_URL);

export const PROMO_PATH = "/promo";
export const PROMO_ORIGIN = promoUrl?.origin ?? null;
export const PROMO_HOST = promoUrl?.hostname ?? null;
/** The link to hand out. */
export const PROMO_LINK = PROMO_ORIGIN ?? `${SITE_URL}${PROMO_PATH}`;
/** The Kakao thumbnail. Ends in .jpg, so proxy.ts leaves it alone on every host. */
export const PROMO_SHARE_IMAGE = `${PROMO_ORIGIN ?? SITE_URL}${PROMO_PATH}/share.jpg`;
