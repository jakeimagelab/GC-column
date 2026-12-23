"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./columnEditorShell.module.css";

// The editor runs in a same-origin frame so PC/모바일 only changes the
// frame's width: the column page's own breakpoints then apply exactly as
// on a phone. The editor inside keeps its state and undo history.
export function ColumnEditorShell({ src }: { src: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [viewport, setViewport] = useState<"pc" | "mobile">("pc");
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "glory-editor-viewport") setViewport(event.data.viewport === "mobile" ? "mobile" : "pc");
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, []);
  const choose = (next: "pc" | "mobile") => {
    setViewport(next);
    frame.current?.contentWindow?.postMessage({ type: "glory-editor-viewport-set", viewport: next }, window.location.origin);
  };
  return <div className={styles.shell} data-viewport={viewport}>
    {viewport === "mobile" ? <div className={styles.switch} role="group" aria-label="화면 폭">
      <button type="button" onClick={() => choose("pc")}>PC</button>
      <button type="button" aria-pressed="true" onClick={() => choose("mobile")}>모바일</button>
    </div> : null}
    <iframe ref={frame} className={styles.frame} src={src} title="칼럼 편집" />
  </div>;
}
