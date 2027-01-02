import type { NextConfig } from "next";
import { resolveSiteUrl } from "./lib/site-url.mjs";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const columnImages = supabaseUrl
  ? new URL("/storage/v1/object/public/column-images/**", supabaseUrl)
  : undefined;

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || (process.env.UI_TEST_MODE === "1" ? ".next-qa" : ".next"),
  reactStrictMode: true,
  env: { NEXT_PUBLIC_SITE_URL: resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL) },
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  devIndicators: false,
  outputFileTracingIncludes: { "/promo/share.jpg": ["./public/uploads/promotion/promo-*.webp"] },
  skipTrailingSlashRedirect: true,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: columnImages ? [columnImages] : [],
  },
  async redirects() {
    return [
      { source: "/en", destination: "/", permanent: true },
      { source: "/zh", destination: "/", permanent: true },
      { source: "/column/all", destination: "/column", permanent: true },
    ];
  },
};

export default nextConfig;
