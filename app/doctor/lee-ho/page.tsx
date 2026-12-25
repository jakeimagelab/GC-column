import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ColumnFooter } from "@/components/ColumnFooter";
import { ColumnHeader } from "@/components/ColumnHeader";
import { FloatingQuickMenu } from "@/components/FloatingQuickMenu";
import { ImageSlot } from "@/components/ImageSlot";
import { JsonLd } from "@/components/JsonLd";
import { DoctorFlipProfile } from "@/components/motion/DoctorFlip";
import { getImage, getText, type SiteContent } from "@/content/site-content-types";
import { SITE_URL } from "@/content/site";
import { treatments, treatmentPageHref } from "@/content/treatments";
import { hasTreatmentBodyPage } from "@/content/treatments/index";
import type { Column } from "@/content/types";
import { getColumnCardCover } from "@/lib/column-cover";
import { byPublication } from "@/lib/column-filters";
import { getPublishedColumns } from "@/lib/columnsRepo";
import { readPublicSiteContent } from "@/lib/contentStore";
import { hasLivePromotions } from "@/lib/promotionsRepo";
import { graph } from "@/lib/seo";
import { buildPublicMetadata } from "@/lib/seoSettings";
import { getDisplayedHours, splitLines } from "@/lib/site-info";
import { getSiteSettings } from "@/lib/siteSettings";
import { Body, Inline, Lines, OutlineText } from "./ProfileText";
import styles from "./profile.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const content = await readPublicSiteContent();
  return buildPublicMetadata(content, { title: getText(content, "seo.doctor.title"), description: getText(content, "seo.doctor.description"), pathname: "/doctor/lee-ho" });
}

function primaryHours(value: string) {
  return (value.split("/")[0] ?? value).trim().replaceAll("-", "–");
}

const compact = (value: string) => value.replace(/\s+/g, "").toLowerCase();

// "주요 시술": each line links only when its treatment has a full detail page.
function treatmentLinks(content: SiteContent) {
  return splitLines(getText(content, "doctor.specialties")).map((label) => {
    const treatment = treatments.find((item) => [item.name, item.menuName].some((name) => name && compact(name) === compact(label)));
    const href = treatment && hasTreatmentBodyPage(treatment.slug) ? treatmentPageHref(treatment.slug) : undefined;
    return { label, href, color: treatment?.brandColor ?? "var(--taupe)" };
  });
}

function readTime(content: SiteContent, column: Column) {
  return getText(content, "doctor.profile.readMinutes").replace("{minutes}", String(column.readMinutes));
}

export default async function DoctorProfilePage() {
  const [content, promotionOpen, published, { geo }] = await Promise.all([readPublicSiteContent(), hasLivePromotions(), getPublishedColumns(), getSiteSettings()]);
  const doctorName = getText(content, "doctor.name");
  const columns = published.filter((column) => column.author.includes(doctorName)).toSorted(byPublication);
  const [featured, ...others] = columns;
  const listed = others.slice(0, 4);
  const careers = [...splitLines(getText(content, "doctor.careers")), ...splitLines(getText(content, "doctor.education"))];
  const consultants = splitLines(getText(content, "doctor.consultants"));
  const associations = [...splitLines(getText(content, "doctor.associations")), ...splitLines(getText(content, "doctor.licenses"))];
  const careerGroups = [
    { id: "careers", label: getText(content, "doctor.profile.careerLabel"), items: careers },
    { id: "consultants", label: getText(content, "doctor.profile.consultantsLabel"), items: consultants },
    { id: "associations", label: getText(content, "doctor.profile.associationsLabel"), items: associations },
  ].filter((group) => group.items.length);
  const links = treatmentLinks(content);
  const yearsText = getText(content, "home.doctor.years");
  const yearsMatch = /^\*\*(\d+)\*\*\s*(.*)$/.exec(yearsText);
  const phone = getText(content, "common.clinic.phone");
  const phoneHref = `tel:${phone.replace(/[^0-9+]/g, "")}`;
  const kakaoUrl = getText(content, "common.quick.kakaoUrl").trim();
  const hours = geo.hours
    ? getDisplayedHours(content)
    : `${getText(content, "home.consult.weekdayLabel")} ${primaryHours(getText(content, "clinic.hours.monday"))} · ${getText(content, "home.consult.saturdayLabel")} ${primaryHours(getText(content, "clinic.hours.saturday"))}`;
  const pageGraph = graph(content, [{ "@type": "ProfilePage", "@id": `${SITE_URL}/doctor/lee-ho#profile`, name: getText(content, "seo.doctor.title"), description: getText(content, "seo.doctor.description"), url: `${SITE_URL}/doctor/lee-ho`, inLanguage: "ko-KR", mainEntity: { "@id": `${SITE_URL}/doctor/lee-ho#physician` }, isPartOf: { "@id": `${SITE_URL}/#website` } }]);

  return (
    // The homepage header and quick menu, in their settled (post-intro) state.
    <main className={`pageFrame ${styles.page}`} data-home-intro data-home-navigation-scope>
      <DoctorFlipProfile />
      <div className={styles.headerSlot}><ColumnHeader content={content} page="home" homeLink promotionOpen={promotionOpen} columnCategories={[...new Set(published.map((column) => column.categorySlug))]} /></div>
      <JsonLd value={pageGraph} />

      <div className={styles.sp} data-doctor-flip-root>
        <div className={styles.bg} data-doctor-flip="plane" aria-hidden="true" />
        <div className={styles.pic}>
          <div className={styles.picFrame} data-doctor-flip="photo">
            <div className={styles.picInner} data-doctor-flip-inner>
              <ImageSlot className={styles.photo} label="대표원장 이호 프로필 사진" alt="글로리의원 대표원장 이호" image={getImage(content, "home.doctor.photo")} sizes="(max-width: 900px) 100vw, 46vw" unoptimized priority />
            </div>
          </div>
        </div>

        <div className={styles.tx}>
          <section className={styles.in} aria-labelledby="doctor-profile-name">
            <OutlineText text="DIRECTOR" flipRole="word" className={styles.inWord} />
            <p className={styles.eye} data-doctor-flip="eyebrow">{getText(content, "home.doctor.eyebrow")}</p>
            <h1 className={styles.name} id="doctor-profile-name" data-doctor-flip="name"><Inline text={getText(content, "home.doctor.title")} /></h1>
            <p className={styles.yr} data-doctor-flip="years">
              {yearsMatch ? <><i>{yearsMatch[1]}</i><span>{yearsMatch[2]}</span></> : <span><Inline text={yearsText} /></span>}
            </p>
            <p className={styles.ld} data-doctor-late><Lines text={getText(content, "doctor.profile.lead")} /></p>
          </section>

          <section className={styles.ph} data-doctor-late>
            <p className={styles.eye}>{getText(content, "doctor.profile.philosophyEyebrow")}</p>
            <h2><Lines text={getText(content, "doctor.philosophyTitle")} /></h2>
            <Body text={getText(content, "doctor.philosophyBody")} />
          </section>

          <section className={`${styles.ph} ${styles.gr}`} data-doctor-late>
            <p className={styles.eye}>{getText(content, "doctor.profile.greetingEyebrow")}</p>
            <h2><Lines text={getText(content, "doctor.greetingTitle")} /></h2>
            <Body text={getText(content, "doctor.greetingBody")} />
            <p className={styles.sg}>{getText(content, "home.vision.signatureTitle")} <b>{getText(content, "home.vision.signatureName")}</b></p>
          </section>
        </div>
      </div>

      <div data-doctor-late>
        <section className={styles.ca} aria-labelledby="doctor-career-title">
          <div className={styles.wr}>
            <div className={styles.hd}>
              <div>
                <p className={styles.eye}>{getText(content, "doctor.profile.careerEyebrow")}</p>
                <h2 id="doctor-career-title"><Inline text={getText(content, "doctor.profile.careerTitle")} /></h2>
              </div>
              <OutlineText text="CAREER" className={styles.hdWord} />
            </div>
            <div className={styles.cg}>
              {careerGroups.map((group) => (
                <div key={group.id}>
                  <h3>{group.label}</h3>
                  <ul>{group.items.map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
              ))}
            </div>
            {links.length ? (
              <div className={styles.tr}>
                <h3>{getText(content, "doctor.profile.treatmentsLabel")}</h3>
                <div>
                  {links.map(({ label, href, color }) => href
                    ? <Link key={label} href={href} style={{ "--c": color } as CSSProperties}>{label}</Link>
                    : <span key={label} style={{ "--c": color } as CSSProperties}>{label}</span>)}
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {featured ? (
          <section className={styles.co} aria-labelledby="doctor-column-title">
            <div className={styles.wr}>
              <div className={styles.hd}>
                <div>
                  <p className={styles.eye}>{getText(content, "doctor.profile.columnEyebrow")}</p>
                  <h2 id="doctor-column-title"><Inline text={getText(content, "doctor.profile.columnTitle")} /></h2>
                </div>
                <OutlineText text="COLUMN" className={styles.hdWord} />
              </div>
              <div className={`${styles.gd} ${listed.length ? "" : styles.gdSingle}`}>
                <Link className={styles.f} href={`/column/${featured.slug}`}>
                  <span className={styles.fImage}><Image src={getColumnCardCover(featured)} alt={`${featured.title} 대표 이미지`} fill sizes="(max-width: 900px) 88vw, 620px" /></span>
                  <h3>{featured.title}</h3>
                  {featured.summary ? <p>{featured.summary}</p> : null}
                  <small>{readTime(content, featured)}</small>
                </Link>
                {listed.length ? (
                  <div>
                    {listed.map((column) => (
                      <Link className={styles.rw} href={`/column/${column.slug}`} key={column.slug}>
                        <span className={styles.rwImage}><Image src={getColumnCardCover(column)} alt={`${column.title} 대표 이미지`} fill sizes="(max-width: 900px) 32vw, 168px" /></span>
                        <span>
                          <h3>{column.title}</h3>
                          <small>{readTime(content, column)}</small>
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        <section className={styles.en} aria-labelledby="doctor-consult-title">
          <div className={styles.wr}>
            <div>
              <h2 id="doctor-consult-title"><Lines text={getText(content, "doctor.profile.consultTitle")} /></h2>
              <p><span className={styles.l}>{getText(content, "home.location.subway")}</span><span className={styles.l}>{hours}</span></p>
            </div>
            <div className={styles.btns}>
              {kakaoUrl ? <a className={styles.k} href={kakaoUrl} target="_blank" rel="noopener noreferrer" data-contact-type="kakao">{getText(content, "common.quick.kakao")}</a> : null}
              <a href={phoneHref} data-contact-type="phone">{phone}</a>
            </div>
          </div>
        </section>
      </div>

      <ColumnFooter content={content} />
      <FloatingQuickMenu content={content} compact homeIntro promotionOpen={promotionOpen} />
    </main>
  );
}
