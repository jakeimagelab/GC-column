"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, KeyboardEvent, type UIEvent, useEffect, useMemo, useRef, useState } from "react";
import { getEquipmentItems, getHeroSlides, getImage, getText, getTypingExamples, getVisionPrinciples, textEditProps, type SiteContent } from "@/content/site-content-types";
import { getTreatment, isTreatmentPageVisible } from "@/content/treatments";
import { getTreatmentDetail } from "@/content/treatments/index";
import { MapPinIcon, PhoneIcon } from "@heroicons/react/24/outline";
import type { Column } from "@/content/types";
import { getColumnCover } from "@/lib/column-cover";
import { getClinicAddress } from "@/lib/site-info";
import { EditableRichText } from "./EditableRichText";
import { ImageSlot } from "./ImageSlot";
import { FooterPolicyLinks } from "./FooterPolicyLinks";
import { getSuggestions, SearchAutocomplete, type SearchSuggestion } from "./SearchAutocomplete";
import type { HomeSearchColumn } from "./HomeQuestionSearch";
import styles from "./HomeMobile.module.css";

type HomeMobileProps = {
  content: SiteContent;
  columns: HomeSearchColumn[];
  latestColumns: Pick<Column, "slug" | "title" | "categorySlug" | "listImage" | "heroImage">[];
  naverUrl: string;
  kakaoMapUrl: string;
  googleUrl: string;
  consultKakaoUrl: string;
  weekdayHours: string;
  saturdayHours: string;
};

const equipmentOrder = ["onda", "thermage-flx", "ulthera-prime", "titanium", "xerf", "tuneface", "shurink", "oligio"];

const equipmentKinds: Record<string, string> = {
  onda: "MICROWAVE", "thermage-flx": "RADIO FREQUENCY", "ulthera-prime": "ULTRASOUND",
  titanium: "LASER", tuneface: "RF · ULTRASOUND", xerf: "RADIO FREQUENCY",
  shurink: "ULTRASOUND", oligio: "RADIO FREQUENCY",
};

const deviceColors: Record<string, string> = { xerf: "#F2B6A6", "thermage-flx": "#4A2C6A", "ulthera-prime": "#F2C94C" };

function formatIndex(value: number) {
  return String(value).padStart(2, "0");
}

function scrollFraction(event: UIEvent<HTMLDivElement>) {
  const { scrollWidth, clientWidth, scrollLeft } = event.currentTarget;
  return Math.max(0, Math.min(1, scrollLeft / Math.max(1, scrollWidth - clientWidth)));
}

function RailProgress({ value, count }: { value: number; count: number }) {
  const width = 100 / Math.max(1, count);
  return <span className={styles.railProgress} aria-hidden="true"><i style={{ width: `${width}%`, left: `${value * (100 - width)}%` }} /></span>;
}

function lines(value: string) {
  return value.split("\n").map((line, index, list) => <span key={`${line}-${index}`}>{line}{index < list.length - 1 ? <br /> : null}</span>);
}

export function HomeMobile({
  content,
  columns,
  latestColumns,
  naverUrl,
  kakaoMapUrl,
  googleUrl,
  consultKakaoUrl,
  weekdayHours,
  saturdayHours,
}: HomeMobileProps) {
  const router = useRouter();
  const questionInputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);
  const [query, setQuery] = useState("");
  const [typingText, setTypingText] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);

  const hero = getHeroSlides(content)[0];
  const heroEditId = hero ? `home.hero.slides.${hero.id}` : "";
  const [principleProgress, setPrincipleProgress] = useState(0);
  const [equipmentProgress, setEquipmentProgress] = useState(0);
  const [roomIndex, setRoomIndex] = useState(0);
  const [mapZoom, setMapZoom] = useState(1);
  const principles = getVisionPrinciples(content);
  const careers = [0, 1, 2, 3, 4, 5].map((index) => getText(content, `home.doctor.career.${index}`));
  const equipment = useMemo(() => {
    const items = getEquipmentItems(content);
    return equipmentOrder.map((id) => items.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [content]);
  const typingExamples = useMemo(() => getTypingExamples(content), [content]);
  const popularQuestions = [0, 1, 2].map((index) => getText(content, `home.question.popular.${index}`));
  const suggestionIndex = useMemo<SearchSuggestion[]>(() => columns.flatMap((column) => [
    { id: `column-${column.slug}`, type: "column" as const, label: column.title, href: `/column/${column.slug}` },
    ...column.faqs.map((faq) => ({ id: `faq-${column.slug}-${faq.id}`, type: "faq" as const, label: faq.q, href: `/column/${column.slug}#${faq.id}` })),
  ]), [columns]);
  const suggestions = useMemo(() => getSuggestions(suggestionIndex, query), [query, suggestionIndex]);
  const suggestionsOpen = inputFocused && suggestions.length > 0;

  const gallery = [
    { key: "lounge", name: "병원 전경" },
    { key: "laser", name: "리셉션" },
    { key: "consult", name: "대기실" },
    { key: "powder", name: "레이저실" },
    { key: "treatment", name: "원장실" },
    { key: "exterior", name: "건물 외관" },
  ].map((item) => ({ ...item, image: getImage(content, `home.gallery.${item.key}`) }));
  const room = gallery[roomIndex];
  const signature = getImage(content, "home.vision.signatureImage");
  const mapImage = getImage(content, "home.location.map");
  const phone = getText(content, "common.clinic.phone");
  const phoneHref = `tel:${phone.replace(/[^0-9+]/g, "")}`;

  const selectSuggestion = (suggestion: SearchSuggestion) => {
    setInputFocused(false);
    router.push(suggestion.href);
  };

  const submitQuestion = (event?: FormEvent) => {
    event?.preventDefault();
    const chosen = activeSuggestion >= 0 ? suggestions[activeSuggestion] : suggestions[0];
    if (chosen) {
      selectSuggestion(chosen);
      return;
    }
    const trimmed = query.trim();
    if (trimmed) router.push(`/column/all?q=${encodeURIComponent(trimmed)}`);
    else questionInputRef.current?.focus();
  };

  const handleQuestionKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && suggestionsOpen) {
      event.preventDefault();
      setActiveSuggestion((value) => (value + 1) % suggestions.length);
    } else if (event.key === "ArrowUp" && suggestionsOpen) {
      event.preventDefault();
      setActiveSuggestion((value) => value <= 0 ? suggestions.length - 1 : value - 1);
    } else if (event.key === "Escape") {
      setInputFocused(false);
    } else if (event.key === "Enter" && !composingRef.current) {
      event.preventDefault();
      submitQuestion();
    }
  };

  useEffect(() => {
    if (query || inputFocused || !typingExamples.length) {
      setTypingText("");
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setTypingText(typingExamples[0] ?? "");
      return;
    }
    let exampleIndex = 0;
    let characterIndex = 0;
    let deleting = false;
    let wait = 0;
    const timer = window.setInterval(() => {
      if (wait > 0) {
        wait -= 1;
        return;
      }
      const word = typingExamples[exampleIndex] ?? "";
      if (!deleting) {
        characterIndex += 1;
        if (characterIndex >= word.length) {
          deleting = true;
          wait = 22;
        }
      } else {
        characterIndex -= 1;
        if (characterIndex <= 0) {
          deleting = false;
          exampleIndex = (exampleIndex + 1) % typingExamples.length;
          wait = 4;
        }
      }
      setTypingText(word.slice(0, Math.max(0, characterIndex)));
    }, 80);
    return () => window.clearInterval(timer);
  }, [inputFocused, query, typingExamples]);


  return (
    <div className={styles.mobileHome} data-home-mobile>
      {hero ? <section className={styles.hero} id="mobile-hero" aria-labelledby="mobile-hero-title">
        <ImageSlot className={styles.heroImage} image={hero.bgImage} label="" alt={hero.bgImage.alt} editId={`${heroEditId}.bgImage`} priority sizes="100vw" />
        <div className={styles.heroCopy}>
          <span {...textEditProps(`${heroEditId}.eyebrow`)}>{hero.eyebrow}</span>
          <h1 id="mobile-hero-title"><span {...textEditProps(`${heroEditId}.title`)}>{hero.title}</span><br /><b {...textEditProps(`${heroEditId}.titleStrong`)}>{hero.titleStrong}</b></h1>
          <p {...textEditProps(`${heroEditId}.description`)}>{hero.description}</p>
        </div>
      </section> : null}

      <section className={styles.questionCard} id="mobile-question" aria-labelledby="mobile-question-title">
        <span className={styles.eyebrow} {...textEditProps("home.question.eyebrow")}>{getText(content, "home.question.eyebrow")}</span>
        <b id="mobile-question-title"><EditableRichText id="home.question.title" value={getText(content, "home.question.title")} /></b>
        <p><EditableRichText id="home.question.description" value={getText(content, "home.question.description")} /></p>
        <form className={styles.questionForm} role="search" onSubmit={submitQuestion}>
          <div className={styles.questionField}>
            {!query ? <span className={styles.typedGhost} aria-hidden="true">{typingText}<i className={styles.caret} /></span> : null}
            <input
              ref={questionInputRef}
              className={styles.questionInput}
              type="search"
              aria-label="칼럼에서 질문 검색"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestionsOpen}
              aria-controls="mobile-home-suggestions"
              aria-activedescendant={suggestionsOpen && activeSuggestion >= 0 ? `mobile-home-suggestions-${activeSuggestion}` : undefined}
              value={query}
              placeholder={getText(content, "home.question.placeholder")}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
              onChange={(event) => { setQuery(event.target.value); setActiveSuggestion(-1); }}
              onCompositionStart={() => { composingRef.current = true; }}
              onCompositionEnd={(event) => { composingRef.current = false; setQuery(event.currentTarget.value); }}
              onKeyDown={handleQuestionKey}
            />
          </div>
          <button className={styles.questionSubmit} type="submit">질문하기</button>
          {suggestionsOpen ? <div className={styles.autocomplete}><SearchAutocomplete id="mobile-home-suggestions" items={suggestions} query={query} activeIndex={activeSuggestion} onActive={setActiveSuggestion} onSelect={selectSuggestion} /></div> : null}
        </form>
        <span className={styles.popularLabel} {...textEditProps("home.question.popularLabel")}>{getText(content, "home.question.popularLabel")}</span>
        <div className={`${styles.horizontalRow} ${styles.popularRow}`}>
          {popularQuestions.map((question) => <button type="button" className={styles.chip} key={question} onClick={() => { setQuery(question); questionInputRef.current?.focus(); }}>{question}</button>)}
        </div>
      </section>

      <section className={`${styles.section} ${styles.director}`} id="mobile-director">
        <div className={styles.directorHeading}><span className={styles.eyebrow} {...textEditProps("home.doctor.eyebrow")}>{getText(content, "home.doctor.eyebrow")}</span><h2 className={styles.sectionTitle}><EditableRichText id="home.doctor.title" value={getText(content, "home.doctor.title")} /></h2></div>
        <div className={styles.directorIntro}>
          <ImageSlot className={styles.directorPhoto} image={getImage(content, "home.doctor.photo")} label="" alt={getImage(content, "home.doctor.photo").alt} editId="home.doctor.photo" sizes="150px" />
          <p className={styles.years}><EditableRichText id="home.doctor.years" value={getText(content, "home.doctor.years")} /></p>
        </div>
        <div className={styles.careerList}>
          {careers.map((career, index) => <div key={index} {...textEditProps(`home.doctor.career.${index}`)}>{career}</div>)}
        </div>
        <div className={styles.directorButtons}><Link className={styles.outlineButton} href="/doctor/lee-ho" {...textEditProps("home.doctor.profileAction")}>{getText(content, "home.doctor.profileAction")}</Link></div>
      </section>

      <section className={styles.vision} id="mobile-vision">
        <div className={styles.visionPhoto}><Image src="/uploads/glory-treatment-pigment-1.webp" alt="" fill sizes="100vw" /></div>
        <div className={styles.visionCopy}>
          <span className={styles.eyebrow} {...textEditProps("home.vision.eyebrow")}>{getText(content, "home.vision.eyebrow")}</span>
          <h2 className={styles.sectionTitle}><EditableRichText id="home.vision.title" value={getText(content, "home.vision.title")} /></h2>
          <p><EditableRichText id="home.vision.description" value={getText(content, "home.vision.description")} /></p>
          <div className={styles.visionSignature}><span {...textEditProps("home.vision.signatureTitle")}>{getText(content, "home.vision.signatureTitle")}</span><ImageSlot className={styles.signature} image={{ ...signature, src: signature.src || "/uploads/glory-director-lee-ho-signature.png" }} label="" alt={signature.alt} editId="home.vision.signatureImage" sizes="110px" /></div>
        </div>
        <div className={`${styles.horizontalRow} ${styles.principleTrack}`} aria-label="진료 철학" onScroll={(event) => setPrincipleProgress(scrollFraction(event))}>
          {principles.map((principle) => <article className={styles.principleCard} key={principle.num}><small {...textEditProps(`home.vision.principles.${principle.num}.num`)}>{principle.num}</small><h3 {...textEditProps(`home.vision.principles.${principle.num}.title`)}>{principle.title}</h3><p {...textEditProps(`home.vision.principles.${principle.num}.desc`)}>{lines(principle.desc)}</p></article>)}
        </div>
        <RailProgress value={principleProgress} count={principles.length} />
      </section>

      <section className={`${styles.section} ${styles.equipmentSection}`} id="mobile-equipment">
        <div className={styles.sectionHeading}><div><span className={styles.eyebrow} {...textEditProps("home.equipment.eyebrow")}>{getText(content, "home.equipment.eyebrow")}</span><h2 className={styles.sectionTitle}><EditableRichText id="home.equipment.title" value={getText(content, "home.equipment.title")} /></h2></div><span className={styles.equipmentHint}>옆으로 넘겨보세요 →</span></div>
        <div className={`${styles.horizontalRow} ${styles.equipmentRow}`} onScroll={(event) => setEquipmentProgress(scrollFraction(event))}>
          {equipment.map((item) => {
            const treatment = getTreatment(item.id);
            const detail = treatment && isTreatmentPageVisible(treatment.slug) && getTreatmentDetail(treatment.categorySlug, treatment.slug);
            return <article className={styles.equipmentCard} key={item.id} style={{ borderTopColor: deviceColors[item.id] ?? "#D9CFC4" }}>
              <ImageSlot className={styles.equipmentImage} image={item.image} label="" alt={item.image.alt || item.name} editId={`home.equipment.items.${item.id}.image`} sizes="182px" />
              <div className={styles.equipmentCopy}><small>{equipmentKinds[item.id]}</small><b {...textEditProps(`home.equipment.items.${item.id}.name`)}>{item.name}</b><EditableRichText id={`home.equipment.items.${item.id}.desc`} value={item.desc} />
              {treatment && detail ? <Link className={styles.equipmentAction} href={treatment.detailPath}>시술 안내 보기 →</Link> : null}
              </div>
            </article>;
          })}
        </div>
        <RailProgress value={equipmentProgress} count={4} />
      </section>

      <section className={`${styles.section} ${styles.facility}`} id="mobile-facility">
        <div className={styles.sectionHeading}><div><span className={styles.eyebrow} {...textEditProps("home.gallery.eyebrow")}>{getText(content, "home.gallery.eyebrow")}</span><h2 className={styles.sectionTitle}><EditableRichText id="home.gallery.title" value={getText(content, "home.gallery.title")} /></h2></div></div>
        <div className={`${styles.horizontalRow} ${styles.roomTabs}`} role="group" aria-label="시설 공간 선택">
          {gallery.map((item, index) => <button key={item.key} type="button" aria-pressed={index === roomIndex} onClick={() => setRoomIndex(index)}>{item.name}</button>)}
        </div>
        <figure className={styles.facilityFigure}>
          <ImageSlot className={styles.facilityPhoto} image={room.image} label="" alt={room.image.alt} editId={`home.gallery.${room.key}`} sizes="100vw" />
          <figcaption aria-live="polite"><span>{room.name}</span><div><span>{formatIndex(roomIndex + 1)} / {formatIndex(gallery.length)}</span><button type="button" aria-label="이전 공간" onClick={() => setRoomIndex((roomIndex + gallery.length - 1) % gallery.length)}>‹</button><button type="button" aria-label="다음 공간" onClick={() => setRoomIndex((roomIndex + 1) % gallery.length)}>›</button></div></figcaption>
        </figure>
      </section>

      <section className={`${styles.section} ${styles.visit}`} id="mobile-location">
        <span className={styles.eyebrow} {...textEditProps("home.location.eyebrow")}>{getText(content, "home.location.eyebrow")}</span>
        <h2 className={styles.sectionTitle}><EditableRichText id="home.location.title" value={getText(content, "home.location.title")} /></h2>
        <p className={styles.distance}>언주역 4번 출구에서 도보<strong>30m</strong></p>
        <div className={styles.facilityMap}>
          <Image src={mapImage.src || "/uploads/gloryclinic-location-map.svg"} alt={mapImage.alt} fill unoptimized sizes="100vw" style={{ transform: `scale(${mapZoom})` }} />
          <div className={styles.mapZoom} role="group" aria-label="지도 확대 축소"><button type="button" disabled={mapZoom >= 2.5} onClick={() => setMapZoom((value) => Math.min(2.5, value + .5))} aria-label="지도 확대">+</button><button type="button" disabled={mapZoom <= 1} onClick={() => setMapZoom((value) => Math.max(1, value - .5))} aria-label="지도 축소">−</button></div>
          <output className={styles.mapScale}>× {mapZoom.toFixed(1)}</output>
        </div>
        <dl className={styles.locationList}>
          <div><dt {...textEditProps("home.location.addressLabel")}>{getText(content, "home.location.addressLabel")}</dt><dd>{getClinicAddress(content)}</dd></div>
          {["subway", "hours", "parking"].map((key) => <div key={key}><dt {...textEditProps(`home.location.${key}Label`)}>{getText(content, `home.location.${key}Label`)}</dt><dd {...textEditProps(`home.location.${key}`)}>{getText(content, `home.location.${key}`)}</dd></div>)}
          <div><dt {...textEditProps("home.location.phoneLabel")}>{getText(content, "home.location.phoneLabel")}</dt><dd><a href={phoneHref}><b>{phone}</b></a></dd></div>
        </dl>
        <div className={styles.mapButtons}><a className={styles.outlineButton} href={naverUrl} target="_blank" rel="noopener noreferrer">네이버 지도</a><a className={styles.outlineButton} href={kakaoMapUrl} target="_blank" rel="noopener noreferrer">카카오맵</a><a className={styles.outlineButton} href={googleUrl} target="_blank" rel="noopener noreferrer">구글 지도</a></div>
      </section>
      <section className={`${styles.section} ${styles.mobileConsult}`}>
        <span className={styles.eyebrow} {...textEditProps("home.consult.eyebrow")}>{getText(content, "home.consult.eyebrow")}</span>
        <h2 className={styles.consultPromise}><EditableRichText id="home.consult.title" value={getText(content, "home.consult.title")} /></h2>
        <p>{getText(content, "home.consult.weekdayLabel")} {weekdayHours} · {getText(content, "home.consult.saturdayLabel")} {saturdayHours}</p>
        {consultKakaoUrl ? <a className={`${styles.primaryButton} ${styles.consultButton}`} href={consultKakaoUrl} target="_blank" rel="noopener noreferrer">카카오톡 상담</a> : null}
      </section>

      <section className={`${styles.section} ${styles.latestSection}`} id="mobile-column">
        <div className={styles.sectionHeading}>
          <div><span className={styles.eyebrow} {...textEditProps("home.latest.eyebrow")}>{getText(content, "home.latest.eyebrow")}</span><h2 className={styles.sectionTitle}><EditableRichText id="home.latest.title" value={getText(content, "home.latest.title")} /></h2></div>
        </div>
        <div className={styles.columnRows}>
          {latestColumns.map((column) => <Link className={styles.columnRow} href={`/column/${column.slug}`} key={column.slug}>
            <span className={styles.articleThumb}><Image src={getColumnCover(column)} alt="" fill sizes="72px" /></span>
            <span className={styles.columnRowText}><b>{column.title}</b></span><span aria-hidden="true">→</span>
          </Link>)}
        </div>
        <Link className={styles.allColumns} href="/column/all" {...textEditProps("home.latest.all")}>{getText(content, "home.latest.all")}</Link>
      </section>

      <footer className={styles.footer}>
        <b>G 글로리의원</b>
        <p>서울 강남구 봉은사로 207, KJ빌딩 3층 · 대표원장 이호 · {phone}</p>
        <FooterPolicyLinks content={content} />
        <p className={styles.notice}>시술 결과는 개인에 따라 다를 수 있으며,<br />부작용이 발생할 수 있습니다.</p>
      </footer>

      <nav className={`${styles.fixedBar} ${styles.bottomBar}`} aria-label="모바일 빠른 상담" data-mobile-bottom-bar="phone">
        <a className={styles.phoneLink} href={phoneHref}><PhoneIcon aria-hidden="true" /><span>전화</span></a>
        <a href="#mobile-location"><MapPinIcon aria-hidden="true" />오시는 길</a>
        {consultKakaoUrl ? <a href={consultKakaoUrl} target="_blank" rel="noopener noreferrer">카카오톡 상담</a> : <a href="#mobile-question">질문하기</a>}
      </nav>
    </div>
  );
}
