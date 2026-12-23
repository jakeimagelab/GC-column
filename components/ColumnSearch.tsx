"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { getText, textEditProps, type SiteContent } from "@/content/site-content-types";
import { getSuggestions, SearchAutocomplete, type SearchSuggestion } from "./SearchAutocomplete";
import { getLegacyConcern } from "@/lib/column-filters";
import styles from "./ColumnSearch.module.css";

export type SearchColumn = {
  slug: string;
  category: string;
  title: string;
  answer: string;
  keywords: string[];
  summary: string;
  concerns: string[];
};

type SearchFaq = { q: string; keywords: string[]; slug: string; id: string };
export type ColumnSearchProps = {
  columns: SearchColumn[];
  content: SiteContent;
  faqIndex: SearchFaq[];
  treatments: string[];
  idPrefix?: string;
  variant?: "default" | "bookmark" | "masthead";
  autoFocus?: boolean;
};

export function ColumnSearch({
  columns,
  content,
  faqIndex,
  treatments,
  idPrefix = "column-search",
  variant = "default",
  autoFocus = false,
}: ColumnSearchProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [resultsVisible, setResultsVisible] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [mobileOpen, setMobileOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popular = [0, 1, 2, 3, 4].map((index) => ({ id: `column.search.popular.${index}`, value: getText(content, `column.search.popular.${index}`) }));
  const suggestionIndex = useMemo<SearchSuggestion[]>(() => [
    ...columns.map((column) => ({ id: `column-${column.slug}`, type: "column" as const, label: column.title, href: `/column/${column.slug}` })),
    ...faqIndex.map((faq) => ({ id: `faq-${faq.slug}-${faq.id}`, type: "faq" as const, label: faq.q, href: `/column/${faq.slug}#${faq.id}` })),
  ], [columns, faqIndex]);
  const suggestions = useMemo(() => getSuggestions(suggestionIndex, query), [query, suggestionIndex]);
  const suggestionsOpen = inputFocused && suggestions.length > 0;
  const suggestionsId = `${idPrefix}-suggestions`;
  const editableProps = (id: string) => variant === "bookmark" ? {} : textEditProps(id);
  const masthead = variant === "masthead";
  const hasSearch = Boolean(searchQuery);

  const runSearch = (nextQuery: string) => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    const trimmed = nextQuery.trim();
    if (trimmed) {
      setSearchQuery(trimmed);
      requestAnimationFrame(() => setResultsVisible(true));
      return;
    }
    setResultsVisible(false);
    hideTimer.current = setTimeout(() => setSearchQuery(""), 200);
  };

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("q")?.trim();
    if (initial) {
      setQuery(initial);
      runSearch(initial);
    }
  }, []);

  useEffect(() => {
    if (!autoFocus) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [autoFocus]);

  useEffect(() => {
    if (composing.current) return;
    const timer = setTimeout(() => runSearch(query), 100);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);

  // Masthead: results open under the top bar, so bring the page to the docked position.
  useEffect(() => {
    if (!masthead || !hasSearch) return;
    const anchor = document.getElementById("column-search-anchor");
    if (!anchor) return;
    if (window.matchMedia("(max-width: 640px)").matches) setMobileOpen(true);
    const top = anchor.getBoundingClientRect().top + window.scrollY;
    if (window.scrollY >= top - 2) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
  }, [masthead, hasSearch]);

  useEffect(() => {
    if (!masthead) return;
    const hash = window.location.hash;
    if ((hash === "#search" || hash === "#column-search-anchor") && window.matchMedia("(max-width: 640px)").matches) setMobileOpen(true);
  }, [masthead]);

  const results = useMemo(() => {
    const q = searchQuery.toLowerCase();
    const concern = getLegacyConcern(q);
    const hit = (value: string) => q.length > 0 && value.toLowerCase().includes(q);
    const faqHits = faqIndex.filter((faq) => hit(faq.q));
    const faqSlugs = new Set(faqHits.map((faq) => faq.slug));
    const matchedColumns = columns.filter((column) => concern
      ? column.concerns.includes(concern)
      : [column.title, column.summary, ...column.keywords].some(hit) || faqSlugs.has(column.slug));
    const matchingSlugs = new Set(matchedColumns.map((column) => column.slug));
    const faqs = faqHits.filter((faq) => matchingSlugs.has(faq.slug));
    const matchedTreatments = treatments.filter((treatment) =>
      treatment.toLowerCase().includes(q) ||
      (q.length > 1 && matchedColumns.some((column) => column.keywords.some((keyword) => treatment.includes(keyword)))),
    );
    const seen = new Set<string>();
    const related: string[] = [];
    matchedColumns.forEach((column) => column.keywords.forEach((keyword) => {
      if (!seen.has(keyword) && keyword.toLowerCase() !== q && related.length < 8) {
        seen.add(keyword);
        related.push(keyword);
      }
    }));
    return { q, matchedColumns, faqs, matchedTreatments, related };
  }, [columns, faqIndex, searchQuery, treatments]);

  const isEmpty = results.matchedColumns.length === 0 && results.faqs.length === 0;
  const chooseQuery = (value: string) => {
    setQuery(value);
    runSearch(value);
    inputRef.current?.focus();
  };
  const selectSuggestion = (suggestion: SearchSuggestion) => {
    setInputFocused(false);
    router.push(suggestion.href);
  };

  const inputRow = (
      <div className={`${styles.inputRow} ${suggestionsOpen ? styles.inputRowOpen : ""}`} data-column-search-box>
        <label htmlFor={idPrefix} {...editableProps("column.search.label")}>{getText(content, "column.search.label")}</label>
        <MagnifyingGlassIcon className={styles.searchIcon} aria-hidden="true" />
        {masthead ? (
          <span className={styles.mastheadPlaceholder} aria-hidden="true" hidden={Boolean(query)}>
            <span className={styles.placeholderA}>{getText(content, "column.search.placeholder")}</span>
            <span className={styles.placeholderB} {...editableProps("column.search.dockedPlaceholder")}>{getText(content, "column.search.dockedPlaceholder")}</span>
          </span>
        ) : null}
        <input
          ref={inputRef}
          id={idPrefix}
          type="search"
          value={query}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={suggestionsOpen}
          aria-controls={suggestionsId}
          aria-activedescendant={suggestionsOpen && activeSuggestion >= 0 ? `${suggestionsId}-${activeSuggestion}` : undefined}
          onFocus={() => setInputFocused(true)}
          onBlur={() => setInputFocused(false)}
          onChange={(event) => { setQuery(event.target.value); setActiveSuggestion(-1); }}
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={(event) => {
            composing.current = false;
            setQuery(event.currentTarget.value);
            runSearch(event.currentTarget.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && suggestionsOpen) { event.preventDefault(); setActiveSuggestion((value) => (value + 1) % suggestions.length); }
            else if (event.key === "ArrowUp" && suggestionsOpen) { event.preventDefault(); setActiveSuggestion((value) => value <= 0 ? suggestions.length - 1 : value - 1); }
            else if (event.key === "Escape") {
              if (masthead && mobileOpen && !suggestionsOpen) setMobileOpen(false);
              setInputFocused(false);
            }
            else if (event.key === "Enter" && !composing.current) {
              if (suggestionsOpen && activeSuggestion >= 0) { event.preventDefault(); selectSuggestion(suggestions[activeSuggestion]); }
              else runSearch(query);
            }
          }}
          placeholder={getText(content, "column.search.placeholder")}
          data-edit-control
        />
        {query ? <button type="button" className={styles.clear} aria-label="검색어 지우기" onClick={() => chooseQuery("")} data-edit-control>{getText(content, "column.search.clear")}</button> : null}
        <button type="button" className={styles.submit} onClick={() => runSearch(query)} data-edit-control>{getText(content, "column.search.submit")}</button>
        {masthead ? (
          <>
            <button
              type="button"
              className={styles.mastheadOpen}
              aria-label="칼럼 검색 열기"
              aria-expanded={false}
              onClick={(event) => {
                // Un-collapse synchronously so the input can take focus inside the tap (opens the mobile keyboard).
                const box = event.currentTarget.closest<HTMLElement>("[data-masthead-search]");
                box?.removeAttribute("data-collapsed");
                box?.setAttribute("data-expanded", "");
                setMobileOpen(true);
                inputRef.current?.focus();
              }}
              data-edit-control
            />
            <button type="button" className={styles.mastheadClose} aria-label="검색 닫기" onClick={() => setMobileOpen(false)} data-edit-control>
              <XMarkIcon aria-hidden="true" />
            </button>
          </>
        ) : null}
        {suggestionsOpen ? <SearchAutocomplete id={suggestionsId} items={suggestions} query={query} activeIndex={activeSuggestion} onActive={setActiveSuggestion} onSelect={selectSuggestion} /> : null}
      </div>
  );

  const resultRegion = searchQuery ? (
        <div className={`${styles.resultRegion} ${resultsVisible ? styles.resultRegionVisible : ""}`} aria-live="polite">
          {!isEmpty ? (
            <div className={styles.results}>
              <div className={styles.related}>
                <b {...editableProps("column.search.relatedKeywords")}>{getText(content, "column.search.relatedKeywords")}</b>
                <div>{results.related.map((keyword) => <button type="button" onClick={() => chooseQuery(keyword)} key={keyword} data-edit-control>{keyword}</button>)}</div>
                <small {...editableProps("column.search.relatedGuide")}>{getText(content, "column.search.relatedGuide")}</small>
              </div>
              <div className={styles.resultContent}>
                <div className={styles.columnResults}>
                  <b><span {...editableProps("column.search.relatedColumns")}>{getText(content, "column.search.relatedColumns")}</span> {results.matchedColumns.length}</b>
                  {results.matchedColumns.slice(0, 3).map((column) => (
                    <Link href={`/column/${column.slug}`} key={column.slug}>
                      <small>{column.category}</small><strong>{column.title}</strong><span>{column.answer}</span>
                    </Link>
                  ))}
                  {results.matchedColumns.length > 3 ? <Link href={`/column?${new URLSearchParams({ q: searchQuery })}#column-search-anchor`}>검색 결과 전체 보기 →</Link> : null}
                </div>
                <div className={styles.faqResults}>
                  <b><span {...editableProps("column.search.relatedQuestions")}>{getText(content, "column.search.relatedQuestions")}</span> {results.faqs.length}</b>
                  {results.faqs.slice(0, 3).map((faq) => <Link href={`/column/${faq.slug}#${faq.id}`} key={`${faq.slug}-${faq.id}`}>Q. {faq.q}</Link>)}
                </div>
                <div className={styles.treatmentLine}><span {...editableProps("column.search.treatmentLink")}>{getText(content, "column.search.treatmentLink")}</span> <b>{results.matchedTreatments.length ? results.matchedTreatments.join(" · ") : getText(content, "column.search.allTreatments")}</b></div>
              </div>
            </div>
          ) : (
            <div className={styles.empty}>
              <div><b><span {...editableProps("column.search.emptyPrefix")}>{getText(content, "column.search.emptyPrefix")}</span> &apos;{searchQuery}&apos; · 0건 <span {...editableProps("column.search.emptySuffix")}>{getText(content, "column.search.emptySuffix")}</span></b><span {...editableProps("column.search.emptyDescription")}>{getText(content, "column.search.emptyDescription")}</span></div>
              <Link href="/column">전체 칼럼 보기 →</Link>
            </div>
          )}
        </div>
      ) : null;

  const popularRow = (
      <div className={`${styles.popular} ${masthead ? styles.mastheadKeywords : ""}`} data-column-keywords data-masthead-keywords={masthead ? "" : undefined}>
        <span>{getText(content, "column.search.popularLabel")}</span>
        {popular.map((keyword) => <button type="button" onClick={() => chooseQuery(keyword.value)} key={keyword.id} data-edit-control data-column-keyword>{keyword.value}</button>)}
      </div>
  );

  if (masthead) {
    return (
      <>
        <div className={`${styles.search} ${styles.masthead}`} data-column-search data-masthead-search data-stage="a" data-expanded={mobileOpen ? "" : undefined}>
          {inputRow}
          {resultRegion}
        </div>
        {popularRow}
      </>
    );
  }

  return (
    <div className={`${styles.search} ${variant === "bookmark" ? styles.bookmark : ""}`} id={variant === "default" ? "search" : undefined} data-column-search>
      {inputRow}
      {resultRegion}
      {popularRow}
    </div>
  );
}
