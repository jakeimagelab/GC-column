"use client";

import { useState, useSyncExternalStore } from "react";
import { AdminButton, AdminTooltip } from "./ui";
import styles from "./columnEditor.module.css";

const key = "glory-admin-editor-coach-seen";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

function seen() {
  try { return window.localStorage.getItem(key) === "1"; }
  catch { return false; }
}

export function EditorCoachmark() {
  const saved = useSyncExternalStore(subscribe, seen, () => true);
  const [closed, setClosed] = useState(false);
  if (saved || closed) return null;

  return <AdminTooltip className={styles.coachmark}>
    <span>회색 글씨를 누르면 그 자리에서 바로 씁니다. 틀(순서·칸)은 고정이라 내용만 채우시면 됩니다.</span>
    <AdminButton variant="ghost" aria-label="글쓰기 도움말 닫기" onClick={() => {
      try { window.localStorage.setItem(key, "1"); } catch { /* Keep the current dismissal. */ }
      setClosed(true);
    }}>✕</AdminButton>
  </AdminTooltip>;
}
