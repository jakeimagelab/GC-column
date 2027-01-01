import type { Metadata } from "next";
import { PromoClosed, PromoPage } from "@/components/promo/PromoPage";
import { readPublicSiteContent } from "@/lib/contentStore";
import { getPublicPromo, promoContact } from "@/lib/promoRepo";
import { PROMO_LINK, PROMO_SHARE_IMAGE } from "@/lib/promoUrl";
import { SITE_URL } from "@/lib/site";

// A page of its own for people who were given the link: not in the site's
// menus, sitemap or llms.txt, and never indexed.
export const dynamic = "force-dynamic";

const title = "글로리의원 프로모션";

export async function generateMetadata(): Promise<Metadata> {
  const promo = await getPublicPromo();
  const first = promo?.data.tabs[0];
  const description = first?.note || title;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    alternates: { types: {} },
    openGraph: {
      type: "website", locale: "ko_KR", siteName: "글로리의원", url: PROMO_LINK, title: first?.title ?? title, description,
      images: first ? [{ url: `${PROMO_SHARE_IMAGE}?v=${Date.parse(promo.updated_at)}`, width: 1200, height: 630, alt: first.title }] : [],
    },
  };
}

export default async function PromoRoute() {
  const promo = await getPublicPromo();
  if (!promo) return <PromoClosed homeUrl={SITE_URL} />;
  return <PromoPage data={promo.data} contact={promoContact(await readPublicSiteContent())} />;
}
