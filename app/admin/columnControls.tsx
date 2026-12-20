"use client";

import { useState } from "react";
import styles from "./columnEditor.module.css";

export function ArchiveButton() {
  return <button className={styles.danger} type="submit" onClick={(event) => {
    if (!window.confirm("이 칼럼을 목록과 공개 사이트에서 숨기시겠어요?")) event.preventDefault();
  }}>삭제</button>;
}

export function ColumnPreviewFrame({ src }: { src: string }) {
  const [mobile, setMobile] = useState(false);
  return <>
    <div className={styles.previewModes} role="group" aria-label="미리보기 화면 크기">
      <button type="button" aria-pressed={!mobile} onClick={() => setMobile(false)}>데스크톱</button>
      <button type="button" aria-pressed={mobile} onClick={() => setMobile(true)}>모바일 390</button>
    </div>
    <div className={styles.previewScroll}>
      <iframe title="공개 칼럼 미리보기" src={src} width={mobile ? 390 : 1440} />
    </div>
  </>;
}
