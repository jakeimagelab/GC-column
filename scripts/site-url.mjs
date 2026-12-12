import nextEnv from "@next/env";
import { resolveSiteUrl } from "../lib/site-url.mjs";

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV === "development");
export const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL);
