import type { MetadataRoute } from "next";
import { getPublishedColumns } from "@/lib/columnsRepo";
import { getActivePromotions } from "@/lib/promotionsRepo";
import { categories } from "@/content/treatments";
import { hasTreatmentBodyPage, treatmentDetails } from "@/content/treatments/index";
import { concernsPage } from "@/content/concerns";
import { SITE_URL } from "@/content/site";
import { getSiteSettings } from "@/lib/siteSettings";
import { matchesBlockedPath } from "@/lib/siteSettingsModel";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { site, geo } = await getSiteSettings();
  if (site.searchAllowed === false) return [];
  const [columns, promotions] = await Promise.all([getPublishedColumns(), getActivePromotions()]);
  const entries: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "monthly", priority: 1, images: [`${SITE_URL}/opengraph-image`] },
    { url: `${SITE_URL}/column`, changeFrequency: "weekly", priority: 0.9, images: [`${SITE_URL}/opengraph-image`] },
    { url: `${SITE_URL}/promotion`, changeFrequency: "weekly", priority: 0.8 },
    ...promotions.map(({ slug, updated_at }) => ({
      url: `${SITE_URL}/promotion/${slug}`, lastModified: updated_at, changeFrequency: "weekly" as const, priority: 0.7,
    })),
    { url: `${SITE_URL}/doctor/lee-ho`, changeFrequency: "monthly", priority: 0.8, images: [`${SITE_URL}/opengraph-image`] },
    { url: `${SITE_URL}${concernsPage.path}`, changeFrequency: "monthly", priority: 0.8, images: [`${SITE_URL}${concernsPage.hero.photo.src}`] },
    // Hero-only treatment pages are noindex: leave them out.
    ...treatmentDetails.filter((treatment) => hasTreatmentBodyPage(treatment.slug)).map((treatment) => ({
      url: `${SITE_URL}/treatments/${treatment.category}/${treatment.slug}`,
      lastModified: treatment.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.8,
      images: treatment.hero.image.src ? [`${SITE_URL}${treatment.hero.image.src}`] : undefined,
    })),
    // Category pages without a published column are noindex: leave them out.
    ...categories.filter((category) => columns.some((column) => column.categorySlug === category.slug))
      .map((category) => ({ url: `${SITE_URL}/column/category/${category.slug}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...columns.map((column) => {
      const image = column.listImage || column.heroImage || column.photo.src;
      return {
        url: `${SITE_URL}/column/${column.slug}`,
        lastModified: column.updatedAt ?? column.publishedAt,
        changeFrequency: "monthly" as const,
        priority: 0.8,
        images: [image ? new URL(image, SITE_URL).href : `${SITE_URL}/column/${column.slug}/opengraph-image`],
      };
    }),
  ];
  return entries.filter(({ url }) => !matchesBlockedPath(new URL(url).pathname, geo.blockedPaths));
}
