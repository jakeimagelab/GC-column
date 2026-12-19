"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { ColumnFaq } from "@/content/types";
import { InlineRichText } from "./motion/HighlightedText";
import styles from "./FaqList.module.css";

export type FaqListItem = ColumnFaq & {
  id?: string;
  href?: string;
};

export type FaqEditor = {
  field: (path: string, value: string, placeholder: string) => ReactNode;
  add: () => ReactNode;
  remove: (index: number) => ReactNode;
  review: (index: number) => ReactNode;
};

type FaqListProps = {
  items: FaqListItem[];
  edit?: FaqEditor;
  variant?: "default" | "magazine" | "article";
  firstOpen?: boolean;
  answerLabel?: string;
  readLabel?: string;
  showReview?: boolean;
  mobileStyle?: "issue" | "detail";
  useSummary?: boolean;
  desktopBreaks?: boolean;
};

function answerParts(value: string) {
  const match = value.match(/^(.+?[.!?])(?:\s+|$)([\s\S]*)$/);
  return match ? { first: match[1], rest: match[2] } : { first: value, rest: "" };
}

export function FaqList({
  items,
  edit,
  variant = "default",
  firstOpen = false,
  answerLabel = "결론부터",
  readLabel = "전문 보기 →",
  showReview = false,
  mobileStyle = "detail",
  useSummary = false,
  desktopBreaks = false,
}: FaqListProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(firstOpen && items.length ? 0 : null);
  const listClassName = `${styles.list} ${edit || variant !== "default" ? styles.magazine : ""} ${variant === "article" ? styles.article : ""}`;

  if (edit) return (
    <div className={listClassName}>
      {items.map((item, index) => (
        <article className={`${styles.item} ${styles.open}`} key={index}>
          <div className={styles.summary}>
            <span className={styles.number}>{String(index + 1).padStart(2, "0")}</span>
            <span className={styles.question}>{edit.field(`faqs.${index}.q`, item.q, "질문을 입력하세요.")}</span>
            {edit.remove(index)}
          </div>
          <div className={styles.answerWrap}>
            <div className={styles.answer}>
              <span>{answerLabel}</span>
              {item.summary !== undefined ? <p>{edit.field(`faqs.${index}.summary`, item.summary, "답변 요약을 입력하세요.")}</p> : null}
              <p>{edit.field(`faqs.${index}.a`, item.a, item.needsReview ? "[원장 확인] 답변을 입력하세요." : "답변을 입력하세요.")}</p>
              {item.needsReview || item.summaryNeedsReview ? edit.review(index) : null}
            </div>
          </div>
        </article>
      ))}
      {edit.add()}
    </div>
  );

  return (
    <div className={listClassName}>
      {items.map((item, index) => {
        const isOpen = openIndex === index;
        const answer = useSummary && item.summary
          ? { first: `${item.summary}${item.summaryNeedsReview ? " [원장 확인]" : ""}`, rest: item.a }
          : answerParts(item.a);
        return (
          <article className={`${styles.item} ${isOpen ? styles.open : ""} ${mobileStyle === "issue" ? styles.issueItem : ""}`} id={item.id} key={`${item.q}-${index}`} data-faq-item>
            <button
              type="button"
              className={styles.summary}
              aria-expanded={isOpen}
              aria-controls={`${item.id ?? `faq-${index + 1}`}-answer`}
              onClick={() => setOpenIndex(isOpen ? null : index)}
            >
              <span className={styles.number}>{String(index + 1).padStart(2, "0")}</span>
              <span className={styles.question}>{item.q}</span>
              <span className={styles.toggle} aria-hidden="true">{variant === "article" && isOpen ? "−" : "+"}</span>
            </button>
            <div
              className={styles.answerWrap}
              id={`${item.id ?? `faq-${index + 1}`}-answer`}
              aria-hidden={!isOpen}
            >
              <div className={styles.answer}>
                <span>{answerLabel}</span>
                <p>
                  <strong className={styles.firstSentence}><InlineRichText value={answer.first} showReview={showReview} desktopBreaks={desktopBreaks} /></strong>
                  {answer.rest ? <span className={styles.answerRest}> <InlineRichText value={answer.rest} showReview={showReview} desktopBreaks={desktopBreaks} /></span> : null}
                </p>
                {item.href ? <Link href={item.href} tabIndex={isOpen ? undefined : -1}>{readLabel}</Link> : null}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
