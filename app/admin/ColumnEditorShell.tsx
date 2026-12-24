"use client";

import styles from "./columnEditorShell.module.css";

// The editor runs in a same-origin frame with its own scroll and undo
// history. PC/모바일 is the editor's own setting: the tools stay as on PC
// and only the canvas changes to a phone frame (see ColumnEditor).
export function ColumnEditorShell({ src }: { src: string }) {
  return <div className={styles.shell}>
    <iframe className={styles.frame} src={src} title="칼럼 편집" />
  </div>;
}
