"use client";

import styles from "./ColumnMobileBar.module.css";

function openAndScroll(id: string) {
  const element = document.getElementById(id);
  if (!element) return;
  if (element instanceof HTMLDetailsElement) element.open = true;
  element.scrollIntoView({ block: "start" });
}

export function ColumnMobileBar({ kakaoHref }: { kakaoHref: string }) {
  return (
    <div className={styles.bbar}>
      <button type="button" onClick={() => openAndScroll("share-actions")}>공유</button>
      <button type="button" onClick={() => openAndScroll("ask-doctor-mobile")}>질문하기</button>
      <a className={styles.kakao} href={kakaoHref} target="_blank" rel="noopener noreferrer">카카오톡 상담</a>
    </div>
  );
}
