import type { Metadata } from "next";
import type { Column } from "@/content/types";
import type { ReaderQuestion } from "@/content/question-types";
import type { SiteContent } from "@/content/site-content-types";
import { getText } from "@/content/site-content-types";
import { getTreatment, treatmentPageHref } from "@/content/treatments";
import { categories } from "@/content/treatments";
import { hasTreatmentBodyPage } from "@/content/treatments/index";
import { SITE_URL } from "@/content/site";
import { localizedAlternates } from "./i18n";
import { stripMotionMarkup } from "./motion";
import { confirmedKeySentences } from "./columnWebzine";
import { doctorExperienceYears } from "./clinicProfile";
import {
  absoluteAsset,
  getClinicAddress,
  getClinicImage,
  getDoctorImage,
  getMapUrls,
  getOpeningHoursSpecification,
  getSameAs,
  splitLines,
} from "./site-info";

const PLACEHOLDER = /(^|\s)\[[^\]]+\]/;

export function hasPlaceholder(value: string) {
  return PLACEHOLDER.test(value);
}

export function publicText(value?: string) {
  const clean = value ? stripMotionMarkup(value).trim() : undefined;
  return clean && !hasPlaceholder(clean) ? clean : undefined;
}

export function formatDateKo(value?: string) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return "";
  return `${year}. ${month}. ${day}.`;
}

export function sentenceDescription(value: string, maxLength = 150) {
  const clean = publicText(value) ?? "";
  if (clean.length <= maxLength) return clean;
  let sentenceEnd = 0;
  for (const match of clean.matchAll(/[.!?。！？](?=\s|$)/g)) {
    if (match.index >= maxLength) break;
    sentenceEnd = match.index + 1;
  }
  if (sentenceEnd > 50) return clean.slice(0, sentenceEnd);
  const candidate = clean.slice(0, maxLength);
  const wordEnd = candidate.lastIndexOf(" ");
  return `${candidate.slice(0, wordEnd > 50 ? wordEnd : maxLength - 1).trim()}…`;
}

export function canonical(pathname: string) {
  const path = pathname === "/" ? "" : pathname.replace(/\/+$/, "");
  return `${SITE_URL}${path}`;
}

export const DEFAULT_TITLE_SUFFIX = "강남 피부과 글로리의원";

export function automaticColumnSeo(column: Pick<Column, "title" | "summary" | "sections" | "key_sentences">, suffix = DEFAULT_TITLE_SUFFIX) {
  const description = confirmedKeySentences(column)[0] || column.summary;
  return {
    title: [publicText(column.title), suffix].filter(Boolean).join(" | "),
    description: sentenceDescription(description, 120),
  };
}

export function columnShareImage(column: Column) {
  return column.ogImage || column.heroImage || null;
}

export type MetadataInput = {
  title: string;
  description: string;
  pathname: string;
  type?: "website" | "article";
  imagePath?: string;
  imageAlt?: string;
  keywords?: string[];
  publishedAt?: string;
  updatedAt?: string;
  authorUrl?: string;
  noIndex?: boolean;
};

export function buildMetadata(content: SiteContent, input: MetadataInput, settings: {
  defaultOgImage?: string;
  titleSuffix?: string;
  defaultDescription?: string;
  searchAllowed?: boolean;
} = {}): Metadata {
  const url = canonical(input.pathname);
  const image = absoluteAsset(input.imagePath || settings.defaultOgImage || "/opengraph-image")!;
  const suffix = settings.titleSuffix || DEFAULT_TITLE_SUFFIX;
  const cleanTitle = input.title.replace(/\s+\|\s+(언주역 글로리의원|글로리의원 언주역|글로리의원 원장 칼럼|강남 피부과 글로리의원)$/, "");
  const title = cleanTitle === suffix || cleanTitle.endsWith(` | ${suffix}`) ? cleanTitle : `${cleanTitle} | ${suffix}`;
  const description = input.description || settings.defaultDescription || "";
  const noIndex = process.env.NODE_ENV === "development" || input.noIndex || settings.searchAllowed === false;
  const article = input.type === "article" ? {
    type: "article" as const,
    publishedTime: input.publishedAt,
    modifiedTime: input.updatedAt,
    authors: input.authorUrl ? [input.authorUrl] : undefined,
  } : { type: "website" as const };

  return {
    title,
    description,
    keywords: input.keywords,
    alternates: {
      canonical: url,
      languages: localizedAlternates(input.pathname),
      types: { "application/rss+xml": `${SITE_URL}/rss.xml` },
    },
    openGraph: {
      ...article,
      title,
      description,
      url,
      siteName: getText(content, "common.brand.name"),
      locale: "ko_KR",
      images: [{ url: image, alt: input.imageAlt || title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
    robots: noIndex ? { index: false, follow: false } : { index: true, follow: true },
  };
}

function compact(value: unknown): unknown {
  if (Array.isArray(value)) {
    const items = value.map(compact).filter((item) => item !== undefined);
    return items.length ? items : undefined;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value).flatMap(([key, item]) => {
      const clean = compact(item);
      return clean === undefined ? [] : [[key, clean] as const];
    });
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  if (value === undefined || value === null || value === "") return undefined;
  return value;
}

export function commonGraph(content: SiteContent) {
  const address = getClinicAddress(content);
  const area = getText(content, "clinic.areaServed") || "언주역";
  const lat = Number(getText(content, "home.location.lat"));
  const lng = Number(getText(content, "home.location.lng"));
  const hasGeo = Number.isFinite(lat) && Number.isFinite(lng) && getText(content, "home.location.lat").trim() && getText(content, "home.location.lng").trim();
  const specialty = getText(content, "clinic.showSpecialty") === "true" ? { "@id": "https://schema.org/Dermatology" } : undefined;
  const openingHours = getOpeningHoursSpecification(content);
  const mapUrls = getMapUrls(content);
  const clinicImage = getClinicImage(content);
  const logo = absoluteAsset(content["common.header.logo"] && !Array.isArray(content["common.header.logo"]) && content["common.header.logo"].type !== "text" ? content["common.header.logo"].src : undefined);
  const physicianImage = getDoctorImage(content);
  const knowsAbout = splitLines(getText(content, "doctor.specialties"));

  return [
    compact({
      "@type": "MedicalClinic",
      "@id": `${SITE_URL}/#clinic`,
      name: getText(content, "common.brand.name"),
      alternateName: getText(content, "common.brand.nameEn"),
      url: SITE_URL,
      telephone: getText(content, "common.clinic.phone"),
      address: {
        "@type": "PostalAddress",
        streetAddress: address.includes(area) ? address : `${address} (${area} 인근)`,
        postalCode: getText(content, "clinic.address.postalCode"),
        addressLocality: getText(content, "clinic.address.locality"),
        addressRegion: getText(content, "clinic.address.region"),
        addressCountry: getText(content, "clinic.address.country"),
      },
      areaServed: { "@type": "Place", name: area },
      geo: hasGeo ? { "@type": "GeoCoordinates", latitude: lat, longitude: lng } : undefined,
      openingHoursSpecification: openingHours,
      medicalSpecialty: specialty,
      image: clinicImage,
      logo,
      sameAs: getSameAs(content),
      hasMap: mapUrls.kakao,
      availableService: categories.map(({ name }) => ({ "@type": "MedicalProcedure", name })),
    }),
    compact({
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: getText(content, "common.brand.name"),
      url: SITE_URL,
      inLanguage: "ko-KR",
      publisher: { "@id": `${SITE_URL}/#clinic` },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/column?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    }),
    compact({
      "@type": ["Physician", "Person"],
      "@id": `${SITE_URL}/doctor/lee-ho#physician`,
      name: getText(content, "doctor.name"),
      jobTitle: getText(content, "doctor.jobTitle"),
      worksFor: { "@id": `${SITE_URL}/#clinic` },
      alumniOf: splitLines(getText(content, "doctor.alumniOf")).map((name) => ({ "@type": "EducationalOrganization", name })),
      description: `${area} 글로리의원 ${getText(content, "doctor.jobTitle")} ${getText(content, "doctor.name")} · 피부미용진료 ${doctorExperienceYears(content)}년 경력${publicText(getText(content, "doctor.careers")) ? ` · ${publicText(getText(content, "doctor.careers"))}` : ""}`,
      hasCredential: ["doctor.associations", "doctor.licenses"].flatMap(id =>
        splitLines(getText(content, id)).filter(line => publicText(line)).map(name => ({ "@type": "EducationalOccupationalCredential", name })),
      ),
      image: physicianImage,
      url: `${SITE_URL}/doctor/lee-ho`,
      sameAs: splitLines(getText(content, "doctor.sameAs")),
      knowsAbout,
      medicalSpecialty: specialty,
    }),
  ].filter(Boolean);
}

export function graph(content: SiteContent, nodes: unknown[]) {
  return compact({ "@context": "https://schema.org", "@graph": [...commonGraph(content), ...nodes.map(compact).filter(Boolean)] });
}

export function articleGraph(content: SiteContent, column: Column, categoryName: string, readerQuestions: ReaderQuestion[] = []) {
  const url = `${SITE_URL}/column/${column.slug}`;
  const categoryUrl = `${SITE_URL}/column/category/${column.categorySlug}`;
  const procedures = column.treatmentSlugs.flatMap((slug) => {
    const treatment = getTreatment(slug);
    // Only full treatment pages carry a #procedure node; closed (404) and
    // hero-only pages keep a column-local id.
    const href = hasTreatmentBodyPage(slug) ? treatmentPageHref(slug) : undefined;
    return treatment && publicText(treatment.name) ? [{
      "@type": "MedicalProcedure",
      "@id": href ? `${SITE_URL}${href}#procedure` : `${url}#procedure-${treatment.slug}`,
      name: treatment.name,
    }] : [];
  });
  const faqId = `${url}#faq`;
  const image = absoluteAsset(column.heroImage ?? column.listImage ?? column.photo.src);
  const publicFaqs = column.faqs.flatMap((item, index) => {
    if (item.needsReview || !publicText(item.q) || !publicText(item.a)) return [];
    return [{
      "@type": "Question",
      "@id": `${url}#faq-${index + 1}`,
      name: stripMotionMarkup(item.q),
      acceptedAnswer: { "@type": "Answer", text: stripMotionMarkup(item.a) },
    }];
  });
  const publicFaqQuestions = new Set(publicFaqs.map((item) => String(item.name).replace(/\s+/g, "").replace(/[?？]/g, "")));
  const faq = {
    "@type": "FAQPage",
    "@id": faqId,
    mainEntity: [
      ...publicFaqs,
      ...readerQuestions.flatMap((item) => {
        const normalized = item.question.replace(/\s+/g, "").replace(/[?？]/g, "");
        if (!item.answer || publicFaqQuestions.has(normalized)) return [];
        return [{
          "@type": "Question",
          "@id": `${url}#reader-${item.id}`,
          name: stripMotionMarkup(item.question),
          acceptedAnswer: { "@type": "Answer", text: stripMotionMarkup(item.answer) },
        }];
      }),
    ],
  };
  const video = column.video && publicText(column.video.transcript) && publicText(column.video.src) ? {
    "@type": "VideoObject",
    name: column.title,
    description: sentenceDescription(column.summary),
    thumbnailUrl: absoluteAsset(column.video.poster),
    uploadDate: publicText(column.video.uploadDate),
    contentUrl: absoluteAsset(column.video.src),
    transcript: stripMotionMarkup(column.video.transcript),
  } : undefined;

  return graph(content, [
    {
      "@type": "MedicalWebPage",
      "@id": `${url}#webpage`,
      headline: stripMotionMarkup(column.title),
      description: automaticColumnSeo(column).description,
      url,
      inLanguage: "ko-KR",
      datePublished: column.publishedAt,
      dateModified: column.updatedAt ?? column.publishedAt,
      lastReviewed: column.reviewedAtNeedsReview ? undefined : column.reviewedAt,
      author: { "@id": `${SITE_URL}/doctor/lee-ho#physician` },
      reviewedBy: { "@id": `${SITE_URL}/doctor/lee-ho#physician` },
      publisher: { "@id": `${SITE_URL}/#clinic` },
      isPartOf: { "@id": `${SITE_URL}/#website` },
      image,
      about: procedures,
      mainEntity: { "@id": faqId },
      speakable: { "@type": "SpeakableSpecification", cssSelector: ["#summary", ".key"] },
    },
    faq,
    video,
    {
      "@type": "BreadcrumbList",
      "@id": `${url}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "홈", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "원장 칼럼", item: `${SITE_URL}/column` },
        { "@type": "ListItem", position: 3, name: categoryName, item: categoryUrl },
        { "@type": "ListItem", position: 4, name: stripMotionMarkup(column.title), item: url },
      ],
    },
  ]);
}

export function collectionNodes(pathname: string, title: string, description: string, columns: Column[]) {
  const url = canonical(pathname);
  return [
    {
      "@type": "CollectionPage",
      "@id": `${url}#collection`,
      name: title,
      description,
      url,
      inLanguage: "ko-KR",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      mainEntity: { "@id": `${url}#items` },
    },
    {
      "@type": "ItemList",
      "@id": `${url}#items`,
      itemListElement: columns.map((column, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `${SITE_URL}/column/${column.slug}`,
        name: stripMotionMarkup(column.title),
      })),
    },
  ];
}

export function jsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
