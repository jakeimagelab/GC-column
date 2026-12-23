"use client";

import { useState, type ReactNode } from "react";
import { useConfirm } from "./ui/AdminDialog";
import styles from "./columnEditor.module.css";

// Archive ("삭제") goes through the shared confirm dialog before its form submits.
export function ArchiveButton({ className }: { className?: string }) {
  const [confirm, dialog] = useConfirm();
  return <>
    <button className={className ?? styles.danger} type="button" onClick={async (event) => {
      const form = event.currentTarget.form;
      if (await confirm({ title: "이 칼럼을 삭제할까요?", body: "칼럼 목록과 공개 사이트에서 보이지 않게 됩니다.", confirmLabel: "삭제" })) form?.requestSubmit();
    }}>삭제</button>
    {dialog}
  </>;
}

// Picking a category filters right away; Enter in the search box still submits.
export function SubmitOnChangeSelect({ children, ...props }: React.ComponentProps<"select">) {
  return <select {...props} onChange={(event) => event.currentTarget.form?.requestSubmit()}>{children}</select>;
}

// Shows the first rows and a "N개 더 보기" button for the rest.
export function ShowMoreRows({ total, visible, children, className, buttonClassName }: {
  total: number; visible: number; children: ReactNode; className?: string; buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const rest = total - visible;
  return <>
    <div className={className} data-collapsed={!open && rest > 0 ? "" : undefined} style={{ "--visible-rows": visible } as React.CSSProperties}>{children}</div>
    {!open && rest > 0 ? <button type="button" className={buttonClassName} onClick={() => setOpen(true)}>{rest}개 더 보기</button> : null}
  </>;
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
