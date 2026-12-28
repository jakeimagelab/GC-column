"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bars3Icon, HomeIcon, MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { BrandMark } from "./BrandMark";
import { ImageSlot } from "./ImageSlot";
import { useHeaderScrolled } from "./useHeaderScrolled";
import { getConcernItems, getImage, getText, textEditProps, type SiteContent } from "@/content/site-content-types";
import { siteAvailability } from "@/content/siteAvailability";
import { categories, getTreatmentCategoryPath, isTreatmentPageVisible, megaMenuTreatmentOrder, treatmentPageHref, treatments } from "@/content/treatments";
import styles from "./ColumnHeader.module.css";

// In the desktop menu, groups that are not enabled yet are grey and only say
// "업데이트 중" on hover; "프로모션" is left out while no event is live (promotionOpen).
// columnCategories: categories with at least one published column; a menu
// panel links to its category's columns only when there is one.
// homeLink: also show the way back to the homepage (a menu entry, and an icon on
// phones) where the last menu entry is "원장 칼럼".
// columnBadge: the "원장 칼럼" label next to the logo; off on pages that are not columns.
// heroTone: treatment page heroes. "light" draws the header in dark ink over a light
// background; on phones the header drops its band while the page is at the top.
type ColumnHeaderProps = { variant?: "taupe" | "overlay"; page?: "home" | "main" | "detail" | "promotion"; content: SiteContent; mobileClinicNavigation?: boolean; bookingUrl?: string; lightOnScroll?: boolean; promotionOpen?: boolean; heroTone?: "light" | "dark"; columnCategories?: readonly string[]; homeLink?: boolean; columnBadge?: boolean };
type Panel = "concerns" | (typeof categories)[number]["slug"] | null;

const menuGroups = categories.map((category) => ({
  ...category,
  // Open menus. Pigment shows names and thumbnails only (no pages yet).
  enabled: category.slug === "lifting" || category.slug === "pigment",
  items: megaMenuTreatmentOrder[category.slug].flatMap((slug) => {
    const item = treatments.find((treatment) => treatment.slug === slug);
    if (!item || !isTreatmentPageVisible(slug) || /\[[^\]]+\]/.test(item.name)) return [];
    return [{ ...item, href: treatmentPageHref(item.slug), menuLabel: item.menuName ?? item.name, menuDesc: item.desc.replace(/\s*\[[^\]]+\]\s*/g, " ").trim() }];
  }),
}));

function Flag({ locale }: { locale: "us" | "cn" | "jp" }) {
  if (locale === "us") return <svg viewBox="0 0 28 18" aria-hidden="true"><rect width="28" height="18" fill="#fff"/><path d="M0 1h28M0 4h28M0 7h28M0 10h28M0 13h28M0 16h28" stroke="#b22234" strokeWidth="2"/><rect width="12" height="10" fill="#3c3b6e"/><g fill="#fff"><circle cx="2" cy="2" r=".5"/><circle cx="5" cy="2" r=".5"/><circle cx="8" cy="2" r=".5"/><circle cx="10.5" cy="2" r=".5"/><circle cx="3.5" cy="4.5" r=".5"/><circle cx="6.5" cy="4.5" r=".5"/><circle cx="9.5" cy="4.5" r=".5"/><circle cx="2" cy="7" r=".5"/><circle cx="5" cy="7" r=".5"/><circle cx="8" cy="7" r=".5"/><circle cx="10.5" cy="7" r=".5"/></g></svg>;
  if (locale === "cn") return <svg viewBox="0 0 28 18" aria-hidden="true"><rect width="28" height="18" fill="#de2910"/><path d="m5 2.2.9 2.6h2.7L6.4 6.4l.9 2.6L5 7.4 2.7 9l.9-2.6-2.2-1.6h2.7z" fill="#ffde00"/></svg>;
  return <svg viewBox="0 0 28 18" aria-hidden="true"><rect width="28" height="18" fill="#fff"/><circle cx="14" cy="9" r="5" fill="#bc002d"/></svg>;
}

export function ColumnHeader({ content, variant = "taupe", page = "detail", mobileClinicNavigation = false, bookingUrl, lightOnScroll = false, promotionOpen = false, heroTone, columnCategories = [], homeLink = false, columnBadge = true }: ColumnHeaderProps) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [panelPinned, setPanelPinned] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileCategory, setMobileCategory] = useState<Panel>(null);
  const [activeConcernNumber, setActiveConcernNumber] = useState<string | null>(null);
  const isHome = page === "home";
  const isPromotion = page === "promotion";
  const isColumnMain = page === "main";
  // The logo always leads to the homepage; on the homepage itself it scrolls back to the top.
  const pathname = usePathname();
  const onHomepage = pathname === "/";
  const concernLinks = siteAvailability.concernPages;
  const scrolled = useHeaderScrolled(isHome ? "(min-width: 0px)" : undefined);
  const lightScrolled = lightOnScroll && scrolled;
  const pageScrolled = useHeaderScrolled(heroTone ? undefined : "(min-width: 0px)");
  const heroClass = heroTone ? `${heroTone === "light" ? styles.heroLight : ""} ${pageScrolled ? "" : styles.heroTop}` : "";
  const concerns = getConcernItems(content);
  const activeConcern = concerns.find((concern) => concern.num === activeConcernNumber) ?? concerns[0];
  const concernPhotos = concerns.filter((concern) => concern.image?.src);

  useEffect(() => {
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (surfaceRef.current && !surfaceRef.current.contains(event.target as Node)) {
        setPanel(null);
        setPanelPinned(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsidePress);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePress);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [mobileOpen]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPanel(null);
        setPanelPinned(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  const selectedGroup = panel && panel !== "concerns" ? menuGroups.find((group) => group.slug === panel) : undefined;
  const lastHref = isHome || isPromotion ? "/column" : "/";
  const lastLabel = isHome || isPromotion ? getText(content, "home.header.column") : getText(content, "common.header.homepage");
  const showPanel = (next: Exclude<Panel, null>) => {
    if (next === "concerns" && panel !== "concerns") setActiveConcernNumber(null);
    setPanel(next);
    setPanelPinned(false);
  };
  const togglePanel = (next: Exclude<Panel, null>) => {
    if (panel === next && panelPinned) {
      setPanel(null);
      setPanelPinned(false);
      return;
    }
    setPanel(next);
    setPanelPinned(true);
  };
  const closePanel = () => {
    setPanel(null);
    setPanelPinned(false);
  };
  // A concern item always leads to the top of its page, also when that page is already open.
  const openConcern = (link: string) => {
    closePanel();
    setMobileOpen(false);
    if (pathname === link) window.scrollTo({ top: 0, behavior: "instant" });
  };

  return (<>
    <div className={`${styles.shell} ${styles[variant]} ${isHome ? styles.home : ""} ${isColumnMain ? styles.main : ""} ${isPromotion ? styles.promotion : ""} ${heroClass} ${mobileOpen ? styles.mobileOpen : ""}`}>
      <div
        ref={surfaceRef}
        className={`${styles.surface} ${panel || mobileOpen ? styles.open : ""} ${scrolled ? styles.scrolled : ""} ${lightScrolled ? styles.lightScrolled : ""}`}
        onMouseLeave={() => { if (!panelPinned) setPanel(null); }}
        onBlur={(event) => { if (!panelPinned && !event.currentTarget.contains(event.relatedTarget)) setPanel(null); }}
      >
        <header className={styles.header}>
          <Link className={styles.brand} href="/" onClick={(event) => {
            if (!onHomepage || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            closePanel();
            setMobileOpen(false);
            setMobileCategory(null);
            if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
            window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }));
          }} onMouseEnter={closePanel}>
            <BrandMark image={getImage(content, "common.header.logo")} name={getText(content, "common.brand.name")} compact plain onLightBackground={lightScrolled || (isHome && mobileOpen)} tint={heroTone === "light" ? "#2A211C" : undefined} />
            {columnBadge && !isHome && !isPromotion ? <span className={styles.badge} {...textEditProps("common.header.columnBadge")}>{getText(content, "common.header.columnBadge")}</span> : null}
          </Link>

          <nav className={`${styles.nav} ${homeLink ? styles.navWithHome : ""}`} aria-label="주 메뉴" data-home-intro-nav={isHome ? "" : undefined}>
            {concernLinks
              ? <Link href="/concerns" className={styles.hasMenu} onMouseEnter={() => showPanel("concerns")} onFocus={() => showPanel("concerns")} onClick={() => openConcern("/concerns")} aria-expanded={panel === "concerns"}>피부 고민 <i aria-hidden="true" /></Link>
              : <button type="button" className={styles.hasMenu} onMouseEnter={() => showPanel("concerns")} onFocus={() => showPanel("concerns")} onClick={() => togglePanel("concerns")} aria-expanded={panel === "concerns"}>피부 고민 <i aria-hidden="true" /></button>}
            {menuGroups.map((group) => !group.enabled ? (
              <button type="button" key={group.slug} className={styles.updating} aria-disabled="true" onMouseEnter={closePanel} onFocus={closePanel}>{group.name}<span className={styles.updatingNote}>업데이트 중</span></button>
            ) : group.items.length ? (
              <button type="button" key={group.slug} onMouseEnter={() => showPanel(group.slug)} onFocus={() => showPanel(group.slug)} onClick={() => togglePanel(group.slug)} aria-expanded={panel === group.slug}>{group.name}</button>
            ) : (
              <Link key={group.slug} href={`/column/category/${group.slug}`} onMouseEnter={closePanel}>{group.name}</Link>
            ))}
            {promotionOpen
              ? <Link href="/promotion" onMouseEnter={closePanel} aria-current={isPromotion ? "page" : undefined}>프로모션</Link>
              : null}
            <Link href={lastHref} onMouseEnter={closePanel}>{lastLabel}</Link>
            {homeLink ? <Link href="/" onMouseEnter={closePanel}>{getText(content, "common.header.homepage")}</Link> : null}
          </nav>

          {isPromotion ? <div className={styles.promotionAction}>
            {bookingUrl ? <a href={bookingUrl} target="_blank" rel="noopener noreferrer" data-contact-type="reservation"><span aria-hidden="true">N</span>네이버 예약</a> : null}
          </div> : siteAvailability.localeFlags ? <div className={styles.locales} aria-label="언어 선택">
            <Link href="/?locale=en" aria-label="English"><Flag locale="us" /></Link>
            <Link href="/?locale=zh" aria-label="中文"><Flag locale="cn" /></Link>
            <Link href="/?locale=ja" aria-label="日本語"><Flag locale="jp" /></Link>
          </div> : <div className={styles.locales} aria-hidden="true" /* keeps the menu centred while the flags are off */ />}

          <div className={styles.mobileActions}>
            {homeLink ? <Link className={styles.mobileHome} href="/" aria-label={getText(content, "common.header.homepage")}><HomeIcon aria-hidden="true" /></Link> : null}
            <Link className={styles.mobileSearch} href={mobileClinicNavigation ? "#question" : "/column#search"} aria-label={mobileClinicNavigation ? "질문 검색" : "칼럼 검색"} onClick={() => setMobileOpen(false)}>
              <MagnifyingGlassIcon aria-hidden="true" />
            </Link>
            <button type="button" className={styles.menuButton} aria-label={mobileOpen ? "메뉴 닫기" : "메뉴 열기"} aria-expanded={mobileOpen} onClick={() => { closePanel(); setMobileOpen((value) => !value); }}>
              {mobileOpen ? <XMarkIcon aria-hidden="true" /> : <Bars3Icon aria-hidden="true" />}
            </button>
          </div>
        </header>

        <div className={`${styles.megaMenu} ${panel ? styles.megaMenuVisible : ""}`} aria-hidden={!panel}>
          {panel === "concerns" ? (
            <div className={`${styles.concernPanel} ${concernPhotos.length ? styles.concernPanelWithPreview : ""}`}>
              <div className={styles.concernGrid}>
                {concerns.map((concern) => concernLinks ? (
                  <Link
                    href={concern.link}
                    key={concern.num}
                    data-active={activeConcern?.num === concern.num}
                    onMouseEnter={() => setActiveConcernNumber(concern.num)}
                    onFocus={() => setActiveConcernNumber(concern.num)}
                    onClick={() => openConcern(concern.link)}
                  >
                    <span className={styles.concernNumber}>{concern.num}</span>
                    <span className={styles.concernCopy}><b>{concern.name}</b><small>{concern.desc}</small></span>
                  </Link>
                ) : (
                  // Concern pages are not open yet: hovering still previews the photo, without a link.
                  <div key={concern.num} data-active={activeConcern?.num === concern.num} onMouseEnter={() => setActiveConcernNumber(concern.num)}>
                    <span className={styles.concernNumber}>{concern.num}</span>
                    <span className={styles.concernCopy}><b>{concern.name}</b><small>{concern.desc}</small></span>
                  </div>
                ))}
              </div>
              {concernPhotos.length ? (
                <div className={styles.concernPreview} aria-hidden="true">
                  {concernPhotos.map((concern) => (
                    <div className={styles.concernPreviewFrame} data-active={activeConcern?.num === concern.num} key={concern.num}>
                      <ImageSlot className={styles.concernPhoto} label="" alt="" image={concern.image} editId={`home.concern.items.${concern.num}.image`} sizes="(min-width: 1240px) 340px, 30vw" />
                    </div>
                  ))}
                  {!activeConcern?.image?.src ? <span className={styles.concernPreviewFallback}>{activeConcern?.name}</span> : null}
                </div>
              ) : null}
            </div>
          ) : selectedGroup ? (
            <section className={styles.treatmentPanel}>
              <header>
                <b>{selectedGroup.name}</b>
                <div className={styles.panelHeaderLinks}>
                  {columnCategories.includes(selectedGroup.slug) ? <Link href={getTreatmentCategoryPath(selectedGroup.slug)} onClick={closePanel}>{selectedGroup.name} 칼럼 전체 보기 →</Link> : null}
                  <span>{selectedGroup.nameEn}</span>
                </div>
              </header>
              <div className={`${styles.treatmentGrid} ${selectedGroup.items.length === 5 ? styles.treatmentGridFive : ""}`}>
                {selectedGroup.items.map((item) => {
                  const image = getImage(content, `treatments.${item.slug}.thumbnail`);
                  const hasLocalImage = image.src?.startsWith("/uploads/");
                  const menuNameId = `treatments.${item.slug}.menuName`;
                  const menuLabel = getText(content, menuNameId);
                  const itemContent = <>
                    <span className={styles.itemVisual}>
                      {hasLocalImage ? <ImageSlot className={styles.itemImage} label="" alt={image.alt} image={image} editId={`treatments.${item.slug}.thumbnail`} sizes="70px" unoptimized /> : <span className={styles.itemFallback} aria-hidden="true">{menuLabel.charAt(0)}</span>}
                    </span>
                    <span><b {...textEditProps(menuNameId)}>{menuLabel}</b>{item.menuDesc ? <small>{item.menuDesc}</small> : null}</span>
                  </>;
                  return item.href
                    ? <Link href={item.href} key={item.slug} onClick={closePanel}>{itemContent}</Link>
                    : <div key={item.slug}>{itemContent}</div>;
                })}
              </div>
            </section>
          ) : null}
        </div>

        <div className={`${styles.mobileMenu} ${mobileOpen ? styles.mobileMenuVisible : ""}`} aria-hidden={!mobileOpen}>
          <section>
            <button type="button" aria-expanded={mobileCategory === "concerns"} onClick={() => setMobileCategory(mobileCategory === "concerns" ? null : "concerns")}><span>피부 고민</span><span>{mobileCategory === "concerns" ? "−" : "+"}</span></button>
            {mobileCategory === "concerns" ? <div className={styles.mobileConcernGrid}>
              {concerns.map((concern) => {
                const concernCopy = <span className={styles.concernCopy}><b>{concern.name}</b><small>{concern.desc}</small></span>;
                return concernLinks
                  ? <Link href={concern.link} key={concern.num} onClick={() => openConcern(concern.link)}>{concernCopy}</Link>
                  : <div key={concern.num}>{concernCopy}</div>;
              })}
            </div> : null}
          </section>
          {menuGroups.map((group) => {
            if (!group.enabled && !(isHome && mobileClinicNavigation)) return <section key={group.slug}><button type="button" disabled>{group.name}</button></section>;
            const expanded = mobileCategory === group.slug;
            return group.items.length ? <section key={group.slug}><button type="button" aria-expanded={expanded} onClick={() => setMobileCategory(expanded ? null : group.slug)}><span>{group.name}</span><span>{expanded ? "−" : "+"}</span></button>{expanded ? <div>{group.items.map((item) => {
              const menuNameId = `treatments.${item.slug}.menuName`;
              const menuLabel = getText(content, menuNameId);
              // Same equipment thumbnail as the desktop menu (not an edit slot: the desktop one is).
              const image = getImage(content, `treatments.${item.slug}.thumbnail`);
              const itemContent = <>
                <span className={styles.mobileItemVisual} aria-hidden="true">
                  {image.src?.startsWith("/uploads/") ? <Image src={image.src} alt="" width={48} height={48} unoptimized /> : <span className={styles.itemFallback}>{menuLabel.charAt(0)}</span>}
                </span>
                <span className={styles.mobileItemCopy}><b {...textEditProps(menuNameId)}>{menuLabel}</b>{item.menuDesc ? <small>{item.menuDesc}</small> : null}</span>
              </>;
              return item.href
                ? <Link className={styles.mobileTreatmentItem} href={item.href} key={item.slug} onClick={() => { setMobileOpen(false); setMobileCategory(null); }}>{itemContent}</Link>
                : <div className={styles.mobileTreatmentItem} key={item.slug}>{itemContent}</div>;
            })}</div> : null}</section> : <Link className={styles.mobileCategoryLink} key={group.slug} href={`/column/category/${group.slug}`} onClick={() => setMobileOpen(false)}>{group.name}</Link>;
          })}
          {promotionOpen
            ? <Link className={styles.mobileLastLink} href="/promotion" aria-current={isPromotion ? "page" : undefined} onClick={() => setMobileOpen(false)}>프로모션</Link>
            : <span className={`${styles.mobileLastLink} ${styles.mobileDisabled}`}>프로모션</span>}
          <Link className={styles.mobileLastLink} href={lastHref} onClick={() => setMobileOpen(false)}>{lastLabel}</Link>
          {homeLink ? <Link className={styles.mobileLastLink} href="/" onClick={() => setMobileOpen(false)}>{getText(content, "common.header.homepage")}</Link> : null}
          {siteAvailability.localeFlags ? <div className={styles.mobileLocales} aria-label="언어 선택">
            <Link href="/?locale=en" aria-label="English"><Flag locale="us" /></Link>
            <Link href="/?locale=zh" aria-label="中文"><Flag locale="cn" /></Link>
            <Link href="/?locale=ja" aria-label="日本語"><Flag locale="jp" /></Link>
          </div> : null}
        </div>
      </div>
    </div>
    {/* Phones and tablets: the header itself is fixed, so this keeps its place in the page. */}
    {variant === "taupe" ? <div className={`${styles.spacer} ${isPromotion ? styles.spacerPromotion : ""}`} aria-hidden="true" /> : null}
  </>);
}
