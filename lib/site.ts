import { resolveSiteUrl } from "./site-url.mjs";

export const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
