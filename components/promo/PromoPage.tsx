"use client";

/* The promo page (docs/mockups/promotion/03-promo-page, and 06-promo-page-types
   for the card design a tab can have instead). One component draws
   it for patients (/promo) and inside the admin editor's iframe; the editor
   passes `edit` to lay its buttons over the page without taking up space. */

import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { montserratMedium, montserratSemibold } from "@/app/fonts";
import {
  cardPhotos, discountOf, formatWon, groupColor, indexPromo, isOptionItem, itemLabel, itemsLabel, itemTreatment, listPrice,
  PROMO_PLAIN_DOT, promoPhotoSrc, rowFamilies, tabFilters, titleParts,
  type PromoData, type PromoGroup, type PromoIndex, type PromoItem, type PromoRow, type PromoTab,
} from "@/lib/promo";
import styles from "./promo.module.css";

export type PromoContact = {
  homeUrl: string;
  kakaoUrl: string;
  reserveUrl: string;
  phone: string;
  address: string;
  doctor: string;
};

export type PromoField = "title" | "note" | "group" | "price";
export type PromoTextProps = {
  as: "h1" | "h2" | "p" | "strong";
  field: PromoField;
  /** The tab, group or row this text belongs to. */
  id: string;
  className?: string;
  children: ReactNode;
};

export type PromoEdit = {
  Text: ComponentType<PromoTextProps>;
  selectedRow?: string;
  draggedRow?: string;
  hero: (tab: PromoTab) => ReactNode;
  summary: (group: PromoGroup) => ReactNode;
  below: (tab: PromoTab, group: PromoGroup, last: boolean) => ReactNode;
  empty: (tab: PromoTab) => ReactNode;
  handle: (group: PromoGroup, row: PromoRow) => ReactNode;
};

type Props = {
  data: PromoData;
  contact: PromoContact;
  /** The editor keeps the open tab and the filters itself. */
  tabId?: string;
  onTab?: (id: string) => void;
  filters?: Record<string, string>;
  onFilter?: (tabId: string, family: string) => void;
  edit?: PromoEdit;
};

const fonts = {
  "--promo-en-medium": montserratMedium.style.fontFamily,
  "--promo-en-semibold": montserratSemibold.style.fontFamily,
} as CSSProperties;
const photoClass: Record<string, string> = {
  "promo-lobby.webp": styles.lobby,
  "promo-reception.webp": styles.reception,
  "promo-waiting.webp": styles.waiting,
};
const outside = { target: "_blank", rel: "noopener noreferrer" } as const;
const vars = (values: Record<string, string | null>) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value)) as CSSProperties;

function PlainText({ as: Tag, className, children }: PromoTextProps) {
  return <Tag className={className}>{children}</Tag>;
}

function Dot({ color }: { color?: string | null }) {
  return <i className={styles.dot} style={vars({ "--c": color || PROMO_PLAIN_DOT })} aria-hidden="true" />;
}

/** On a card the size is set apart from the treatment's name. */
function CardItem({ index, item }: { index: PromoIndex; item: PromoItem }) {
  const found = isOptionItem(item) ? index.options.get(item.option) : undefined;
  if (!found) return itemLabel(index, item);
  return <>{found.treatment.name}{found.option.label ? <> <u className={styles.size}>{found.option.label}</u></> : null}</>;
}

function Row({ index, tab, group, row, hidden = false, first = false, reserveUrl, edit }: {
  index: PromoIndex; tab: PromoTab; group: PromoGroup; row: PromoRow; hidden?: boolean; first?: boolean; reserveUrl: string; edit?: PromoEdit;
}) {
  const Text = edit?.Text ?? PlainText;
  const card = tab.layout === "card";
  const discount = tab.showDiscount ? discountOf(listPrice(index, row.items), row.price) : null;
  return <li className={`${card ? styles.card : styles.row} ${hidden ? styles.hidden : ""} ${first ? styles.firstRow : ""}`} data-row={row.id}
    data-selected={edit?.selectedRow === row.id || undefined} data-dragged={edit?.draggedRow === row.id || undefined}>
    {edit?.handle(group, row)}
    <div className={styles.name} data-part="name">
      {row.items.map((item, position) => <span key={isOptionItem(item) ? item.option : item.service}>
        {position ? <em>+</em> : null}
        {isOptionItem(item) ? <Dot color={itemTreatment(index, item)?.color} /> : null}
        {card ? <CardItem index={index} item={item} /> : itemLabel(index, item)}
      </span>)}
      {row.note ? <small>{row.note}</small> : null}
    </div>
    <div className={styles.price} data-part="price">
      {discount ? <><s>{formatWon(discount.list)}원</s><b className={styles.percent}>{discount.percent}%</b></> : null}
      <span className={styles.amount}><Text as="strong" field="price" id={row.id}>{formatWon(row.price)}</Text><u>원</u></span>
    </div>
    {reserveUrl ? <a className={styles.book} href={reserveUrl} {...outside} data-contact-type="reservation">{card ? "네이버 예약" : "예약"}</a> : null}
  </li>;
}

function Group({ index, tab, group, number, family, last, reserveUrl, edit }: {
  index: PromoIndex; tab: PromoTab; group: PromoGroup; number: number; family: string; last: boolean; reserveUrl: string; edit?: PromoEdit;
}) {
  const Text = edit?.Text ?? PlainText;
  const { rows } = group;
  const shown = family ? rows.filter((row) => rowFamilies(index, row).includes(family)) : rows;
  const whole = shown.length === rows.length;
  const summary = !rows.length ? "구성을 추가해 주세요"
    : !whole || rows.length > 1 ? `${shown.length}가지 구성` : itemsLabel(index, rows[0].items);
  return <details className={`${styles.group} ${family && !shown.length ? styles.hidden : ""}`} style={vars({ "--k": groupColor(index, group) })} data-group={group.id} open>
    <summary>
      <span className={styles.number}>{String(number).padStart(2, "0")}</span>
      <div className={styles.groupName}>
        <Text as="h2" field="group" id={group.id}>{group.title}</Text>
        <p>{summary}</p>
      </div>
      {shown.length ? <p className={styles.lowest}><b>{formatWon(Math.min(...shown.map((row) => row.price)))}</b>원{shown.length > 1 ? "부터" : ""}</p> : null}
      <i className={styles.arrow} aria-hidden="true" />
      {edit?.summary(group)}
    </summary>
    {edit?.below(tab, group, last)}
    <ul>{rows.map((row) => <Row key={row.id} index={index} tab={tab} group={group} row={row} hidden={!shown.includes(row)} first={row === shown[0]}
      reserveUrl={reserveUrl} edit={edit} />)}</ul>
    <Included index={index} group={group} />
  </details>;
}

function Included({ index, group }: { index: PromoIndex; group: PromoGroup }) {
  return group.includedServices.length ? <p className={styles.included}>{group.includedServices.map((id) => index.services.get(id)?.name).join(", ")} 포함</p> : null;
}

/** A group's cards. Its name is only said when the tab has more than one. */
function CardGroup({ index, tab, group, named, last, reserveUrl, edit }: {
  index: PromoIndex; tab: PromoTab; group: PromoGroup; named: boolean; last: boolean; reserveUrl: string; edit?: PromoEdit;
}) {
  const Text = edit?.Text ?? PlainText;
  return <div className={styles.cardGroup} data-group={group.id}>
    {named ? <div className={styles.cardHead} data-group-head><Text as="h2" field="group" id={group.id}>{group.title}</Text>{edit?.summary(group)}</div> : null}
    {edit?.below(tab, group, last)}
    <ul>{group.rows.map((row) => <Row key={row.id} index={index} tab={tab} group={group} row={row} reserveUrl={reserveUrl} edit={edit} />)}</ul>
    <Included index={index} group={group} />
  </div>;
}

function CardTab({ index, tab, active, reserveUrl, edit }: { index: PromoIndex; tab: PromoTab; active: boolean; reserveUrl: string; edit?: PromoEdit }) {
  const Text = edit?.Text ?? PlainText;
  const title = titleParts(tab.title), photos = cardPhotos(tab);
  const groups = edit ? tab.groups : tab.groups.filter((group) => group.rows.length);
  return <section className={`${styles.cards} ${active ? "" : styles.hidden}`} data-tab={tab.id} data-columns={tab.columns}>
    <div className={styles.cardHero} data-part="hero">
      {/* Shown whole, in the photo's own shape. */}
      <picture>
        <source media="(max-width: 900px)" srcSet={promoPhotoSrc(photos.mobile)} />
        <img src={promoPhotoSrc(photos.pc)} alt="" />
      </picture>
      <Text as="h1" field="title" id={tab.id}><span>{title.number}{title.first}</span><b>{title.rest}</b></Text>
      {tab.note ? <Text as="p" field="note" id={tab.id} className={styles.cardNote}>{tab.note}</Text> : null}
      {edit?.hero(tab)}
    </div>
    <div className={styles.cardGroups}>
      {groups.map((group, position) => <CardGroup key={group.id} index={index} tab={tab} group={group} named={groups.length > 1}
        last={position === groups.length - 1} reserveUrl={reserveUrl} edit={edit} />)}
      {edit && !groups.length ? edit.empty(tab) : null}
      <p className={styles.notice}>1회 금액, 부가세 별도<br />결과는 개인에 따라 다르며,<br />부작용이 있을 수 있습니다.</p>
    </div>
  </section>;
}

function Tab({ data, index, tab, active, filter, onFilter, reserveUrl, edit }: {
  data: PromoData; index: PromoIndex; tab: PromoTab; active: boolean; filter?: string;
  onFilter: (family: string, chip: HTMLElement) => void; reserveUrl: string; edit?: PromoEdit;
}) {
  const Text = edit?.Text ?? PlainText;
  const filters = tabFilters(data, index, tab);
  const family = filters.some((entry) => entry.family === filter) ? filter ?? "" : "";
  const title = titleParts(tab.title);
  // Patients never see a group that has no rows yet.
  const groups = edit ? tab.groups : tab.groups.filter((group) => group.rows.length);
  const visible = family ? groups.filter((group) => group.rows.some((row) => rowFamilies(index, row).includes(family))) : groups;
  return <section className={active ? undefined : styles.hidden} data-tab={tab.id}>
    <nav className={styles.filters} aria-label="시술, 장비 선택"><div>
      <button type="button" className={styles.chip} aria-pressed={!family} onClick={(event) => onFilter("", event.currentTarget)}>전체</button>
      {filters.map((entry) => <button type="button" key={entry.family} className={`${styles.chip} ${entry.color ? styles.colored : ""}`}
        style={vars({ "--c": entry.color, "--t": entry.chipText })} aria-pressed={family === entry.family}
        onClick={(event) => onFilter(entry.family, event.currentTarget)}><Dot color={entry.color} />{entry.family}</button>)}
    </div></nav>
    <div className={`${styles.hero} ${photoClass[tab.photo] ?? ""}`} data-part="hero"
      style={{ backgroundImage: `url("${promoPhotoSrc(tab.photo)}")` }}>
      <span className={styles.outline} aria-hidden="true">GLORY</span>
      <p className={styles.eyebrow}>PROMOTION</p>
      <Text as="h1" field="title" id={tab.id}>
        <span>{title.number ? <i>{title.number}</i> : null}{title.first}</span><b>{title.rest}</b>
      </Text>
      {tab.note ? <Text as="p" field="note" id={tab.id} className={styles.note}>{tab.note}</Text> : null}
      {edit?.hero(tab)}
    </div>
    <div className={styles.groups}>
      {groups.map((group, position) => <Group key={group.id} index={index} tab={tab} group={group} number={visible.indexOf(group) + 1}
        family={family} last={position === groups.length - 1} reserveUrl={reserveUrl} edit={edit} />)}
      {edit && !groups.length ? edit.empty(tab) : null}
      <p className={styles.notice}>1회 기준, 부가세 별도 금액입니다.<br />시술 가능 여부와 범위는 진료 후 결정합니다.<br />결과는 개인에 따라 다르며,<br />부작용이 있을 수 있습니다.</p>
    </div>
  </section>;
}

export function PromoPage({ data, contact, tabId, onTab, filters, onFilter, edit }: Props) {
  const [ownTab, setOwnTab] = useState(data.tabs[0]?.id);
  const [ownFilters, setOwnFilters] = useState<Record<string, string>>({});
  const main = useRef<HTMLElement>(null), tabRow = useRef<HTMLElement>(null);
  const index = indexPromo(data);
  const wanted = tabId ?? ownTab;
  const current = data.tabs.some((tab) => tab.id === wanted) ? wanted : data.tabs[0]?.id;
  const { homeUrl, kakaoUrl, reserveUrl, phone } = contact;
  const phoneHref = phone ? `tel:${phone.replace(/[^0-9+]/g, "")}` : "";

  // The open tab stays in sight when the row is wider than the screen.
  useEffect(() => {
    const row = tabRow.current, tab = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && tab) row.scrollLeft = tab.offsetLeft - row.clientWidth / 2 + tab.offsetWidth / 2;
  }, [current]);

  // A new tab or filter starts from the top of the list.
  function toTop() {
    const element = main.current, view = element?.ownerDocument.defaultView;
    if (element && view && view.scrollY > element.offsetTop) view.scrollTo(0, element.offsetTop);
  }
  function chooseTab(id: string) {
    flushSync(() => (onTab ?? setOwnTab)(id));
    toTop();
  }
  function chooseFilter(tab: string, family: string, chip: HTMLElement) {
    flushSync(() => onFilter ? onFilter(tab, family) : setOwnFilters((before) => ({ ...before, [tab]: family })));
    const strip = chip.parentElement;
    strip?.scrollTo({ left: chip.offsetLeft - strip.clientWidth / 2 + chip.offsetWidth / 2, behavior: "smooth" });
    toTop();
  }

  return <div className={`${styles.page} ${data.tabs.length > 1 ? "" : styles.single}`} style={fonts} data-promo-page>
    <header className={styles.header}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <a href={homeUrl}><img src="/uploads/promotion/promo-logo-beige.webp" alt="글로리의원" width={420} height={87} /></a>
      <nav aria-label="상담, 예약">
        {kakaoUrl ? <a className={styles.headerKakao} href={kakaoUrl} {...outside} data-contact-type="kakao">카톡 상담</a> : null}
        {reserveUrl ? <a className={styles.headerReserve} href={reserveUrl} {...outside} data-contact-type="reservation">네이버 예약</a> : null}
        <a className={styles.home} href={homeUrl}>홈페이지</a>
      </nav>
    </header>
    <main ref={main}>
      {data.tabs.length > 1 ? <nav ref={tabRow} className={styles.tabs} aria-label="분류">
        {data.tabs.map((tab) => <button type="button" key={tab.id} className={tab.visible ? undefined : styles.unseen} aria-pressed={tab.id === current}
          onClick={() => chooseTab(tab.id)}>{tab.name}</button>)}
      </nav> : null}
      {data.tabs.map((tab) => tab.layout === "card" ? <CardTab key={tab.id} index={index} tab={tab} active={tab.id === current} reserveUrl={reserveUrl} edit={edit} />
        : <Tab key={tab.id} data={data} index={index} tab={tab} active={tab.id === current} filter={(filters ?? ownFilters)[tab.id]}
        onFilter={(family, chip) => chooseFilter(tab.id, family, chip)} reserveUrl={reserveUrl} edit={edit} />)}
    </main>
    <section className={styles.closing}><h2>상담부터 시술까지,<b>대표원장이 직접 진행합니다</b></h2></section>
    <footer className={styles.footer}>{contact.address}<br />{[contact.doctor, phone].filter(Boolean).join(" · ")}</footer>
    <nav className={styles.bar} aria-label="빠른 상담">
      {phoneHref ? <a href={phoneHref} data-contact-type="phone">전화</a> : null}
      {kakaoUrl ? <a href={kakaoUrl} {...outside} data-contact-type="kakao">카톡 상담</a> : null}
      {reserveUrl ? <a className={styles.barReserve} href={reserveUrl} {...outside} data-contact-type="reservation">네이버 예약</a> : null}
    </nav>
  </div>;
}

/** While the page is not public: nothing but this line and the way home. */
export function PromoClosed({ homeUrl }: { homeUrl: string }) {
  return <main className={`${styles.page} ${styles.closed}`} data-promo-page>
    <p>준비 중입니다</p>
    <a href={homeUrl}>홈페이지</a>
  </main>;
}
