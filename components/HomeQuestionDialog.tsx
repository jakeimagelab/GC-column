"use client";

import { useEffect, useRef } from "react";
import { getText, type SiteContent } from "@/content/site-content-types";
import { QuestionForm } from "./QuestionForm";
import styles from "./HomeQuestionDialog.module.css";

export function HomeQuestionDialog({ content, columnSlug = null }: { content: SiteContent; columnSlug?: string | null }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    let restore: (() => void) | undefined;

    const open = () => {
      if (dialog.open) return;
      const previousFocus = document.activeElement;
      const previousOverflow = document.body.style.overflow;
      dialog.showModal();
      document.body.style.overflow = "hidden";
      closeRef.current?.focus({ preventScroll: true });
      restore = () => {
        document.body.style.overflow = previousOverflow;
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
          previousFocus.focus({ preventScroll: true });
        }
      };
    };
    const close = () => {
      restore?.();
      restore = undefined;
    };

    // On phones and tablets the column page hides its inline question box,
    // so a link to #ask-doctor opens this dialog instead.
    const openFromHash = () => {
      if (columnSlug && window.location.hash === "#ask-doctor" && window.matchMedia("(max-width: 1023px)").matches) open();
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    window.addEventListener("glory:open-home-question", open);
    dialog.addEventListener("close", close);
    return () => {
      window.removeEventListener("hashchange", openFromHash);
      window.removeEventListener("glory:open-home-question", open);
      dialog.removeEventListener("close", close);
      if (dialog.open) dialog.close();
      close();
    };
  }, [columnSlug]);

  return (
    <dialog
      ref={dialogRef}
      id={columnSlug ? "column-question-dialog" : "home-question-dialog"}
      className={styles.dialog}
      aria-label={getText(content, "qna.title")}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <button ref={closeRef} type="button" className={styles.close} aria-label="질문 팝업 닫기" onClick={() => dialogRef.current?.close()}>×</button>
      <QuestionForm content={content} columnSlug={columnSlug} compact idSuffix="modal" headingTag={columnSlug ? "p" : "h2"} />
    </dialog>
  );
}
