import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FloatingQuickMenu } from "@/components/FloatingQuickMenu";
import { JsonLd } from "@/components/JsonLd";
import { TreatmentDetailTemplate } from "@/components/treatments/TreatmentDetailTemplate";
import { TreatmentHeroPage } from "@/components/treatments/TreatmentHeroPage";
import { TreatmentPreviewPage } from "@/components/treatments/TreatmentPreviewPage";
import { TreatmentSwitcher } from "@/components/treatments/TreatmentSwitcher";
import { getColumnCategorySlugs, getPublishedColumns } from "@/lib/columnsRepo";
import { SITE_URL } from "@/content/site";
import {
  getCategory,
  getTreatment,
  getTreatmentCategoryPath,
  isTreatmentPageOpen,
  megaMenuTreatmentOrder,
  treatmentPageHref,
  treatments as treatmentSummaries,
} from "@/content/treatments";
import { getTreatmentHero } from "@/content/treatments/heroes";
import { getTreatmentDetail, hasTreatmentBodyPage } from "@/content/treatments/index";
import { getPublicTreatmentFaqs, getTreatmentReviewDate, getTreatmentShortAnswer, isTreatmentTextPublic } from "@/content/treatments/public";
import type { TreatmentDetail } from "@/content/treatments/types";
import { getText, type SiteContent } from "@/content/site-content-types";
import { readPublicSiteContent } from "@/lib/contentStore";
import { hasLivePromotions } from "@/lib/promotionsRepo";
import { graph } from "@/lib/seo";
import { buildPublicMetadata } from "@/lib/seoSettings";

type TreatmentPageProps = { params: Promise<{ category: string; slug: string }> };

export const dynamicParams = false;

function plainText(value: string) {
  return value.replace(/\n+/g, " ").replace(/[ \t]+/g, " ").trim();
}

function absoluteAsset(path?: string) {
  return path ? new URL(path, SITE_URL).href : undefined;
}

function withSummaryAccent(treatment: TreatmentDetail) {
  const summary = getTreatment(treatment.slug);
  // A light brand colour (온다) is not used as the page's text accent; that
  // page keeps its own accent. A page with its own point colour (울쎄라: dark
  // text, yellow rules) keeps its accent too.
  return summary?.brandColor && !summary.brandTextColor && !treatment.point ? { ...treatment, accent: summary.brandColor } : treatment;
}

async function relatedColumnsFor(treatment: TreatmentDetail) {
  if (treatment.relatedColumnsTitle) {
    return (await getPublishedColumns())
      .filter((column) => column.treatmentSlugs.includes(treatment.slug))
      .sort((first, second) => (second.publishedAt ?? "").localeCompare(first.publishedAt ?? ""))
      .slice(0, 3);
  }
  if (!treatment.relatedColumnSlug) return [];
  return (await getPublishedColumns()).filter((column) => column.slug === treatment.relatedColumnSlug);
}

// The open pages of this category, in the header menu's order and with its names.
// Each with its own colour: the brand colour, or the point colour of its page.
function switcherItems(category: TreatmentDetail["category"], content: SiteContent) {
  return megaMenuTreatmentOrder[category].flatMap((slug) => {
    const href = treatmentPageHref(slug);
    const color = getTreatment(slug)?.brandColor ?? getTreatmentDetail(category, slug)?.point ?? "#b5a595";
    return href ? [{ slug, href, label: getText(content, `treatments.${slug}.menuName`), color }] : [];
  });
}

export function generateStaticParams() {
  return treatmentSummaries
    // Only open treatment pages exist; any other address answers 404.
    .filter((treatment) => isTreatmentPageOpen(treatment.slug))
    .map((treatment) => ({ category: treatment.categorySlug, slug: treatment.slug }));
}

export async function generateMetadata({ params }: TreatmentPageProps): Promise<Metadata> {
  const { category, slug } = await params;
  if (!isTreatmentPageOpen(slug)) return {};
  // Hero-only pages (no body yet) take the noindex branch below.
  const treatment = hasTreatmentBodyPage(slug) ? getTreatmentDetail(category, slug) : undefined;
  const content = await readPublicSiteContent();

  if (!treatment) {
    const summary = getTreatment(slug);
    if (!summary || summary.categorySlug !== category) return {};
    return buildPublicMetadata(content, {
      title: `${summary.name} | 글로리의원 언주역`,
      description: summary.desc,
      pathname: summary.detailPath,
      noIndex: true,
    });
  }

  return buildPublicMetadata(content, {
    title: `${treatment.name} | 글로리의원 언주역`,
    description: plainText(treatment.hero.oneLiner),
    pathname: `/treatments/${treatment.category}/${treatment.slug}`,
    imagePath: treatment.hero.image.src,
    authorUrl: `${SITE_URL}/doctor/lee-ho`,
  });
}

export default async function TreatmentPage({ params }: TreatmentPageProps) {
  const { category, slug } = await params;
  if (!isTreatmentPageOpen(slug)) notFound();

  const detail = hasTreatmentBodyPage(slug) ? getTreatmentDetail(category, slug) : undefined;
  const [content, promotionOpen, columnCategories] = await Promise.all([readPublicSiteContent(), hasLivePromotions(), getColumnCategorySlugs()]);
  if (!detail) {
    const summary = getTreatment(slug);
    if (!summary || summary.categorySlug !== category) notFound();
    const heroVisual = getTreatmentHero(slug);
    if (heroVisual) return (
      <div className="pageFrame">
        <TreatmentHeroPage treatment={summary} visual={heroVisual} content={content} promotionOpen={promotionOpen} columnCategories={columnCategories} />
        <FloatingQuickMenu content={content} promotionOpen={promotionOpen} />
      </div>
    );
    return (
      <div className="pageFrame">
        <TreatmentPreviewPage
          treatment={summary}
          categoryName={getCategory(summary.categorySlug)?.name ?? summary.categorySlug}
          content={content}
        />
        <FloatingQuickMenu content={content} promotionOpen={promotionOpen} />
      </div>
    );
  }

  const treatment = withSummaryAccent(detail);
  const categoryTreatments = switcherItems(treatment.category, content);
  const url = `${SITE_URL}/treatments/${treatment.category}/${treatment.slug}`;
  const relatedColumns = await relatedColumnsFor(treatment);
  // The RELATED COLUMN card, also when that column is not in the list above.
  const featuredColumn = treatment.relatedColumnSlug
    ? relatedColumns.find((column) => column.slug === treatment.relatedColumnSlug) ?? (await getPublishedColumns()).find((column) => column.slug === treatment.relatedColumnSlug)
    : undefined;
  const physician = { "@id": `${SITE_URL}/doctor/lee-ho#physician` };
  const shortAnswer = getTreatmentShortAnswer(treatment);
  const reviewedAt = getTreatmentReviewDate(treatment);
  const faqEntities = getPublicTreatmentFaqs(treatment.faq).map((faq, index) => ({
    "@type": "Question",
    "@id": `${url}#faq-${index + 1}`,
    name: faq.q,
    acceptedAnswer: {
      "@type": "Answer",
      text: plainText(faq.a),
      author: physician,
    },
  }));
  // Columns linked on the page: the list under the hero and the card.
  const relatedLinks = [...new Set([...relatedColumns, ...(featuredColumn ? [featuredColumn] : [])].map((column) => `${SITE_URL}/column/${column.slug}`))];
  const procedureId = `${url}#procedure`;
  const pageId = `${url}#webpage`;
  const faqId = `${url}#faq`;
  // The compare figures on the page, captioned with the text shown under them.
  const compare = treatment.kind === "device" ? treatment.compare : undefined;
  const compareRows = compare?.rows.filter((row) => !row.needsReview && row.values.every(isTreatmentTextPublic)) ?? [];
  const compareImages = compare?.figures?.length && compareRows.length
    ? compare.figures.map((figure, index) => ({
      src: figure.fx,
      alt: [compare.columns[index + 1], ...compareRows.map((row) => `${row.label} ${row.values[index]}`)].join(" · "),
    }))
    : [compare?.illustration];
  const images = [treatment.hero.image, treatment.directorPhoto, ...compareImages].flatMap((image, index) =>
    image?.src ? [{
      "@type": "ImageObject",
      "@id": `${url}#image-${index + 1}`,
      contentUrl: absoluteAsset(image.src),
      caption: image.alt,
    }] : []
  );
  const tipAreas = treatment.kind === "device" ? treatment.handpieceTips?.tips
    .flatMap((tip) => tip.area.split(" · "))
    .filter(isTreatmentTextPublic) : undefined;
  const bodyLocation = tipAreas?.length ? [...new Set(tipAreas)]
    : treatment.bodyLocation && !treatment.bodyLocation.needsReview && isTreatmentTextPublic(treatment.bodyLocation.value)
      ? treatment.bodyLocation.value : undefined;
  const structured = graph(content, [
    ...images,
    {
      "@type": "MedicalProcedure",
      "@id": procedureId,
      name: treatment.name,
      alternateName: treatment.nameEn,
      procedureType: treatment.kind === "device" ? { "@id": "https://schema.org/NoninvasiveProcedure" } : undefined,
      bodyLocation,
      description: plainText(treatment.hero.oneLiner),
      url,
      mainEntityOfPage: { "@id": pageId },
      image: absoluteAsset(treatment.hero.image.src),
    },
    {
      "@type": "MedicalWebPage",
      "@id": pageId,
      name: treatment.name,
      headline: treatment.name,
      description: plainText(treatment.hero.oneLiner),
      url,
      inLanguage: "ko-KR",
      author: physician,
      reviewedBy: reviewedAt ? physician : undefined,
      lastReviewed: reviewedAt,
      abstract: shortAnswer ? plainText(shortAnswer.answer) : undefined,
      publisher: { "@id": `${SITE_URL}/#clinic` },
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": procedureId },
      image: images.map((image) => ({ "@id": image["@id"] })),
      relatedLink: relatedLinks.length ? relatedLinks : undefined,
      mainEntity: { "@id": procedureId },
      mainEntityOfPage: url,
    },
    faqEntities.length ? {
      "@type": "FAQPage",
      "@id": faqId,
      isPartOf: { "@id": pageId },
      mainEntity: faqEntities,
    } : undefined,
    {
      "@type": "BreadcrumbList",
      "@id": `${url}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "홈", item: SITE_URL },
        {
          "@type": "ListItem",
          position: 2,
          name: getCategory(treatment.category)?.name ?? treatment.category,
          item: `${SITE_URL}${getTreatmentCategoryPath(treatment.category)}`,
        },
        { "@type": "ListItem", position: 3, name: treatment.name, item: url },
      ],
    },
  ]);

  return (
    <div className="pageFrame">
      <JsonLd value={structured} />
      <TreatmentDetailTemplate treatment={treatment} content={content} relatedColumns={relatedColumns} featuredColumn={featuredColumn} promotionOpen={promotionOpen} columnCategories={columnCategories} categoryTreatments={categoryTreatments} />
      {categoryTreatments.length > 1 ? <TreatmentSwitcher items={categoryTreatments} current={treatment.slug} label={`${getCategory(treatment.category)?.name ?? treatment.category} 시술 바로가기`} /> : null}
      <FloatingQuickMenu content={content} promotionOpen={promotionOpen} />
    </div>
  );
}
