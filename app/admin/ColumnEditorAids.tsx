"use client";

import { useEffect, useState, type RefObject } from "react";
import type { Editor } from "@tiptap/react";
import { paragraphSplitSuggestions, type SplitRequest } from "./columnEditorExtensions";
import styles from "./columnEditorV2.module.css";

// Editing aids drawn over the canvas, never inside the text: anything inside
// a paragraph, even an empty marker, can change how the browser wraps it,
// and the canvas must wrap exactly as the public page does.
//  - Review notes ([광고 검토], [원장 확인]) are left out of the text as on
//    the page; a tag beside the column names them and a dot marks the spot.
//  - Paragraph-break suggestions: a dot between the two sentences.
type Review = { key: string; label: string; top: number; left: number; tagTop: number; tagX: number; tagSide: "left" | "right" };
type Dot = { key: string; top: number; left: number; request: Omit<SplitRequest, "rect"> };

/** A tag with its gap; with less room beside the column it goes under its spot. */
const TAG_ROOM = 176;

export function EditorInlineAids({ editor, host, frame }: { editor: Editor | null; host: RefObject<HTMLDivElement | null>; frame: RefObject<HTMLDivElement | null> | null }) {
  const [aids, setAids] = useState<{ reviews: Review[]; dots: Dot[] }>({ reviews: [], dots: [] });

  useEffect(() => {
    if (!editor) return;
    let pending = 0;
    const measure = () => {
      pending = 0;
      const canvas = host.current;
      if (!canvas || editor.isDestroyed) return;
      const view = editor.view, base = canvas.getBoundingClientRect();
      const device = frame?.current?.getBoundingClientRect();
      const reviews: Review[] = [], rows = new Map<number, number>();
      view.dom.querySelectorAll<HTMLElement>(".rv[data-review]").forEach((element, index) => {
        if (element.closest("[data-web-hidden]") || element.previousElementSibling?.matches(".rv[data-review]") && element.previousElementSibling.nextSibling === element) return;
        let pos: number;
        try { pos = view.posAtDOM(element, 0); } catch { return; }
        const spot = view.coordsAtPos(pos, -1);
        // Beside the reading column (outside boxes such as the summary).
        const block = (element.closest("[data-editor-chunk] article") ?? element.parentElement)?.getBoundingClientRect();
        if (!block || !spot.bottom) return;
        // Tags on one line sit side by side.
        const row = Math.round(spot.top);
        const order = rows.get(row) ?? 0;
        rows.set(row, order + 1);
        const tagTop = spot.top - base.top + order * 22;
        const beside = block.right - base.left + 14 + TAG_ROOM <= base.width;
        reviews.push(device
          ? { key: `${index}`, label: element.dataset.review ?? "", top: spot.bottom - base.top - 3, left: spot.right - base.left - 3, tagTop, tagX: base.right - device.left + 12, tagSide: "right" }
          : { key: `${index}`, label: element.dataset.review ?? "", top: spot.bottom - base.top - 3, left: spot.right - base.left - 3, ...(beside ? { tagTop, tagX: block.right - base.left + 14, tagSide: "left" as const } : { tagTop: spot.bottom - base.top + 4 + order * 22, tagX: 8, tagSide: "right" as const }) });
      });
      const dots: Dot[] = [];
      for (const suggestion of paragraphSplitSuggestions(editor.state)) {
        // In the middle of the space between the two sentences.
        let spot: { top: number; bottom: number; right: number }, next: { top: number; right: number };
        try { spot = view.coordsAtPos(suggestion.at, -1); next = view.coordsAtPos(suggestion.pos, -1); } catch { continue; }
        if (!spot.bottom) continue;
        const middle = Math.abs(next.top - spot.top) < 2 && next.right > spot.right ? (spot.right + next.right) / 2 : spot.right + 2;
        dots.push({ key: `${suggestion.pos}:${suggestion.index}`, top: (spot.top + spot.bottom) / 2 - base.top - 3.5, left: middle - base.left - 3.5, request: { pos: suggestion.pos, text: suggestion.text, index: suggestion.index } });
      }
      setAids({ reviews, dots });
    };
    const schedule = () => { if (!pending) pending = requestAnimationFrame(measure); };
    schedule();
    editor.on("transaction", schedule);
    const resize = new ResizeObserver(schedule);
    resize.observe(editor.view.dom);
    if (host.current) resize.observe(host.current);
    window.addEventListener("resize", schedule);
    editor.view.dom.addEventListener("load", schedule, true);
    void document.fonts.ready.then(schedule);
    return () => {
      cancelAnimationFrame(pending);
      editor.off("transaction", schedule);
      resize.disconnect();
      window.removeEventListener("resize", schedule);
      editor.view.dom.removeEventListener("load", schedule, true);
    };
  }, [editor, host, frame]);

  if (!editor) return null;
  return <div className={styles.aidLayer} data-editor-aid="">
    {aids.reviews.map((review) => <span key={`spot-${review.key}`} className={styles.reviewSpot} style={{ top: review.top, left: review.left }} />)}
    {aids.reviews.map((review) => <span key={`tag-${review.key}`} className={styles.reviewTag} style={review.tagSide === "left" ? { top: review.tagTop, left: review.tagX } : { top: review.tagTop, right: review.tagX }}>{review.label} · 웹에는 표시되지 않음</span>)}
    {aids.dots.map((dot) => <button key={dot.key} type="button" className={styles.splitDot} style={{ top: dot.top, left: dot.left }} aria-label="여기서 문단을 나눌까요?"
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => editor.view.dom.dispatchEvent(new CustomEvent<SplitRequest>("column-editor-split", { bubbles: true, detail: { ...dot.request, rect: event.currentTarget.getBoundingClientRect() } }))} />)}
  </div>;
}
