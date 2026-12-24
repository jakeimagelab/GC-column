import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { JsonLd } from "@/components/JsonLd";
import { PromotionArtwork, PromotionCard } from "@/components/PromotionCard";
import { SITE_URL } from "@/content/site";
import { getImage, getText } from "@/content/site-content-types";
import { getTreatment, isTreatmentPageVisible, treatmentPageHref } from "@/content/treatments";
import { adminSession } from "@/lib/adminColumnStore";
import { isAdminPreview } from "@/lib/adminPreview";
import { getColumnBySlug } from "@/lib/columnsRepo";
import { readPublicSiteContent } from "@/lib/contentStore";
import { validPromotionSlug } from "@/lib/promotionPaths";
import { promotionPeriod, promotionStatus, promotionStatusLabels } from "@/lib/promotions";
import { getActivePromotions, getAdminPromotionBySlug, promotionRequestTime } from "@/lib/promotionsRepo";
import { buildPublicMetadata } from "@/lib/seoSettings";
import { PromotionBooking, PromotionFrame, treatmentNotice } from "../PromotionFrame";
import styles from "../promotion.module.css";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string | string[] }> };

const resolveEvent = cache(async (slug: string, preview: boolean) => {
  if (!validPromotionSlug(slug)) redirect("/promotion");
  if (preview && !isAdminPreview() && !await adminSession()) notFound();
  const active = await getActivePromotions();
  const event = preview ? await getAdminPromotionBySlug(slug) : active.find((row) => row.slug === slug);
  if (!event) redirect("/promotion");
  return { event, others: active.filter((row) => row.id !== event.id).slice(0, 3) };
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ slug }, search, content] = await Promise.all([params, searchParams, readPublicSiteContent()]);
  const preview = search.preview !== undefined;
  const { event } = await resolveEvent(slug, preview);
  const metadata = await buildPublicMetadata(content, {
    title: event.title, description: event.summary, pathname: `/promotion/${slug}`,
    imagePath: event.thumb_image, imageAlt: event.title, noIndex: preview,
  });
  if (event.summary) return metadata;
  return {
    ...metadata, description: null,
    openGraph: { ...metadata.openGraph, description: undefined },
    twitter: { ...metadata.twitter, description: undefined },
  };
}

export default async function PromotionDetailPage({ params, searchParams }: Props) {
  const [{ slug }, search, content] = await Promise.all([params, searchParams, readPublicSiteContent()]);
  const preview = search.preview !== undefined;
  const { event, others } = await resolveEvent(slug, preview);
  const period = promotionPeriod(event);
  const booking = event.booking_url ?? getText(content, "common.quick.reserveUrl").trim();
  const phone = getText(content, "common.clinic.phone");
  const relativeUrl = `/promotion/${event.slug}`;
  const column = event.related_column_slug ? await getColumnBySlug(event.related_column_slug) : undefined;
  const treatment = event.related_treatment && isTreatmentPageVisible(event.related_treatment) ? getTreatment(event.related_treatment) : undefined;
  const items = event.items.filter((item) => item.name.trim());
  const hasRegularPrice = items.some((item) => item.regular_price.trim());
  const hasEventPrice = items.some((item) => item.event_price.trim());
  const firstPrice = event.items[0]?.event_price.trim();
  const status = preview ? promotionStatus(event, promotionRequestTime()) : "live";
  const crumbs = ["홈", "프로모션", event.title].map((name, index) => ({
    "@type": "ListItem", position: index + 1, name,
    item: new URL(["/", "/promotion", relativeUrl][index], SITE_URL).href,
  }));
  const sticky = <div className={styles.sticky} data-mobile-bottom-bar="tablet">
    <div className={styles.wrap}>
      <div className={styles.stickyDetails}><b>{event.title}</b>
        {period.end ? <span>~ {period.end}</span> : null}
        {firstPrice ? <strong>{firstPrice}부터</strong> : null}
      </div>
      {booking ? <PromotionBooking url={booking} /> : null}
    </div>
  </div>;

  return <PromotionFrame content={content} sticky={sticky} lightOnScroll>
    <JsonLd value={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs }} />
    <nav className={`${styles.wrap} ${styles.breadcrumb}`} aria-label="현재 위치">
      <Link href="/">홈</Link><span aria-hidden="true">›</span><Link href="/promotion">프로모션</Link>
      <span aria-hidden="true">›</span><span aria-current="page">{event.title}</span>
    </nav>
    {preview ? <p className={`${styles.wrap} ${styles.previewNotice}`}>관리자 미리보기</p> : null}
    <section className={`${styles.wrap} ${styles.hero}`}>
      <PromotionArtwork promotion={event} />
      <div className={styles.detailCopy}>
        <div className={styles.tags}>{event.category ? <span className={styles.tag}>{event.category}</span> : null}
          <span className={`${styles.tag} ${styles.status}`}>{promotionStatusLabels[status]}</span>
        </div>
        <h1>{event.title}</h1>
        {event.summary ? <p className={styles.summary}>{event.summary}</p> : null}
        {period.label || event.target ? <dl className={styles.facts}>
          {period.label ? <><dt>기간</dt><dd>{period.label}</dd></> : null}
          {event.target ? <><dt>대상</dt><dd>{event.target}</dd></> : null}
        </dl> : null}
        {items.length ? <table className={styles.prices}>
          <thead><tr><th scope="col">시술 구성</th>
            {hasRegularPrice ? <th scope="col">정상가</th> : null}
            {hasEventPrice ? <th scope="col">이벤트가</th> : null}
          </tr></thead>
          <tbody>{items.map((item, index) => <tr key={index}>
            <td>{item.name}{item.sub ? <small>{item.sub}</small> : null}</td>
            {hasRegularPrice ? <td>{item.regular_price ? <s>{item.regular_price}</s> : null}</td> : null}
            {hasEventPrice ? <td>{item.event_price ? <b>{item.event_price}</b> : null}</td> : null}
          </tr>)}</tbody>
        </table> : null}
        {booking || phone ? <div className={styles.buttons}>
          {booking ? <PromotionBooking url={booking} /> : null}
          {phone ? <a className={styles.phone} href={`tel:${phone.replace(/[^0-9+]/g, "")}`} data-contact-type="phone">전화 문의 {phone}</a> : null}
        </div> : null}
        <div className={styles.notice}>
          <p>{treatmentNotice}</p>
          {event.notice ? <p>{event.notice}</p> : null}
        </div>
      </div>
    </section>

    {event.detail_image ? <section className={styles.poster} aria-label="이벤트 상세">
      <div className={styles.wrap}>
        <span className={styles.eyebrow}>Event Detail</span>
        {/* Posters are uploaded as optimized WebP files with their original aspect ratio. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={event.detail_image} alt={event.detail_image_alt} loading="lazy" />
      </div>
    </section> : null}

    {treatment || column ? <section className={`${styles.wrap} ${styles.related}`}>
      <div><span className={styles.eyebrow}>Related</span><h2>이벤트 시술,<br />먼저 알아보기</h2></div>
      <div>
        {treatment ? (() => {
          const href = treatmentPageHref(treatment.slug);
          const itemContent = <>
            <span className={styles.treatmentImage} style={{ backgroundImage: `url(${JSON.stringify(treatment.slug === "onda" ? "/uploads/promotion/glory-equipment-onda-body.png" : getImage(content, `treatments.${treatment.slug}.thumbnail`).src ?? "")})` }} aria-hidden="true" />
            <span><span className={styles.eyebrow}>Treatment</span><b>{treatment.name} 시술 자세히 보기</b></span><span aria-hidden="true">→</span>
          </>;
          return href ? <Link className={styles.relatedLink} href={href}>{itemContent}</Link> : <div className={styles.relatedLink}>{itemContent}</div>;
        })() : null}
        {column ? <Link className={styles.relatedLink} href={`/column/${column.slug}`}>
          <span className={styles.relatedColumn} aria-hidden="true">COLUMN</span>
          <span><span className={styles.eyebrow}>Director&apos;s Column</span><b>{column.title}</b></span><span aria-hidden="true">→</span>
        </Link> : null}
      </div>
    </section> : null}

    {others.length ? <section className={styles.otherEvents}>
      <div className={styles.wrap}>
        <header><h2>다른 진행 중인 이벤트</h2><Link href="/promotion">전체 보기 →</Link></header>
        <div className={styles.grid}>{others.map((other) => <PromotionCard key={other.id} promotion={other} />)}</div>
      </div>
    </section> : null}
  </PromotionFrame>;
}
