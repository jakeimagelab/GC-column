"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./newColumn.module.css";

const sections = [
  { title: "히어로 · 질문형 제목", description: "환자가 실제로 묻는 질문이 제목이 됩니다", kind: "hero" },
  { title: "핵심 요약 3줄 + 30초 영상", description: "바쁜 독자가 30초 안에 핵심을 봅니다", kind: "summary" },
  { title: "짧은 답 · 결론 먼저", description: "결론을 먼저, 이유는 아래에서", kind: "answer" },
  ...["01", "02", "03", "04"].map((number) => ({
    title: `${number} 질문 섹션`, description: "질문 하나에 답 하나", kind: "question" as const, number,
  })),
  { title: "함께 읽을 글 · 자주 묻는 질문 · 작성자", description: "글 끝에서 다음 글과 상담으로 이어집니다", kind: "footer" },
] as const;

function Wireframe({ section }: { section: (typeof sections)[number] }) {
  const lines = <div className={styles.wireLines}><i /><i /><i /></div>;
  switch (section.kind) {
    case "hero":
      return <div className={styles.wireSplit}><div className={styles.wireHeadline}><i /><i /><small /></div><span className={styles.wirePhoto} /></div>;
    case "summary":
      return <div className={styles.wireSplit}><div className={styles.wireSummary}>
        {["①", "②", "③"].map((number) => <div key={number}><b>{number}</b><i /></div>)}
      </div><span className={styles.wireVideo}>▶</span></div>;
    case "answer":
      return <div className={styles.wireAnswer}>{lines}</div>;
    case "question":
      return <div className={styles.wireQuestion}><b>{section.number}</b><div>{lines}<i /><span className={styles.wireMedia} /></div></div>;
    case "footer":
      return <div className={styles.wireFooter}>
        <div className={styles.wireCards}><span /><span /><span /></div>
        <div className={styles.wireFaq}><span>+</span><span>+</span></div>
        <div className={styles.wireAuthor}><span /><i /></div>
      </div>;
  }
}

export function FormatPreview() {
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const triggers = useRef<(HTMLButtonElement | null)[]>([]);
  const popup = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const pointerWithin = useRef(false);
  const pointerType = useRef("");

  function open(index: number) {
    window.clearTimeout(closeTimer.current);
    setActive(index);
  }

  function leave() {
    pointerWithin.current = false;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setActive((current) => current !== null && document.activeElement === triggers.current[current] ? current : null);
    }, 160);
  }

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useLayoutEffect(() => {
    if (active === null) return;
    const trigger = triggers.current[active];
    const panel = popup.current;
    if (!trigger || !panel) return;

    function position() {
      if (!trigger || !panel) return;
      const margin = 8;
      const anchor = trigger.getBoundingClientRect();
      const above = anchor.top >= panel.offsetHeight + margin * 2;
      const centered = anchor.left + (anchor.width - panel.offsetWidth) / 2;
      const top = above ? anchor.top - panel.offsetHeight - margin : anchor.bottom + margin;
      panel.style.left = `${Math.max(margin, Math.min(centered, document.documentElement.clientWidth - panel.offsetWidth - margin))}px`;
      panel.style.top = `${Math.max(margin, Math.min(top, window.innerHeight - panel.offsetHeight - margin))}px`;
      panel.dataset.placement = above ? "above" : "below";
    }

    function dismiss(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && !trigger?.contains(target) && !panel?.contains(target)) setActive(null);
    }

    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setActive(null);
    }

    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, { capture: true, passive: true });
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", escape);
    };
  }, [active]);

  return <>
    <div className={styles.format} role="group" aria-label="칼럼 포맷 미리보기">
      {sections.map((section, index) => (
        <button key={section.title} type="button" aria-describedby={`${id}-format-${index}`}
          ref={(element) => { triggers.current[index] = element; }}
          onPointerEnter={(event) => {
            if (event.pointerType !== "mouse") return;
            pointerWithin.current = true;
            open(index);
          }}
          onPointerLeave={(event) => { if (event.pointerType === "mouse") leave(); }}
          onPointerDown={(event) => { pointerType.current = event.pointerType; }}
          onFocus={() => { if (pointerType.current !== "touch") open(index); }}
          onBlur={() => {
            pointerType.current = "";
            if (!pointerWithin.current) leave();
          }}
          onClick={(event) => {
            window.clearTimeout(closeTimer.current);
            if (event.detail && pointerType.current === "touch") {
              setActive((current) => current === index ? null : index);
            } else open(index);
          }}>
          {section.title}<span aria-hidden="true" />
          {active !== index ? <span hidden id={`${id}-format-${index}`}>{section.description}</span> : null}
        </button>
      ))}
    </div>
    {active !== null ? createPortal(
      <div key={active} className={styles.formatPopup} ref={popup} role="tooltip" id={`${id}-format-${active}`}
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return;
          pointerWithin.current = true;
          window.clearTimeout(closeTimer.current);
        }}
        onPointerLeave={(event) => { if (event.pointerType === "mouse") leave(); }}>
        <strong>{sections[active].title}</strong>
        <p>{sections[active].description}</p>
        <div className={styles.wireframe} aria-hidden="true"><Wireframe section={sections[active]} /></div>
      </div>,
      document.body,
    ) : null}
  </>;
}
