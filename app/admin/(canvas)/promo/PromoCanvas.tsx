"use client";

/* The patient page inside the editor's iframe, with the editing aids laid over
   it: every aid is absolute or an outline, so nothing on the page moves. */

import { createContext, useContext, useEffect, useMemo, useRef, useState, type FocusEvent, type FormEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { PromoPage, type PromoContact, type PromoEdit, type PromoTextProps } from "@/components/promo/PromoPage";
import { formatWon, parseWon, promoLimits, setRowPrice, type PromoData } from "@/lib/promo";
import { findGroup, findRow, findTab, move, type Recipe, type Selection } from "./promoEditorState";
import styles from "./canvas.module.css";

type Actions = {
  phone: boolean;
  update: (recipe: Recipe) => void;
  commit: () => void;
};
const CanvasContext = createContext<Actions | null>(null);

/** Keeps the caret as many digits from the end as it was before the commas moved. */
function formatInPlace(element: HTMLElement, price: number) {
  const view = element.ownerDocument.defaultView, selection = view?.getSelection();
  const text = element.textContent ?? "";
  const offset = selection?.focusNode?.nodeType === 3 && element.contains(selection.focusNode) ? selection.focusOffset : text.length;
  let digits = text.slice(offset).replace(/\D/g, "").length;
  const next = price ? formatWon(price) : "";
  element.textContent = next;
  let caret = next.length;
  while (caret > 0 && digits > 0) if (/\d/.test(next[--caret])) digits--;
  // In front of a comma, so that Backspace takes a digit and not the comma.
  if (next[caret - 1] === ",") caret--;
  if (element.firstChild) selection?.collapse(element.firstChild, caret);
}

const oneLine = (text: string, max?: number) => text.replace(/\s+/g, " ").trim().slice(0, max);

function EditText({ as: Tag, field, id, className, children }: PromoTextProps) {
  const { phone, update, commit } = useContext(CanvasContext)!;
  // While the text is being typed in, the browser owns what is inside; React
  // keeps drawing what it had and starts afresh when the field is left.
  const [kept, setKept] = useState<ReactNode>(null);
  const [round, setRound] = useState(0);
  if (phone) return <Tag className={className} data-field={field} data-id={id}>{children}</Tag>;

  function input(event: FormEvent<HTMLElement>) {
    const element = event.currentTarget;
    if (field === "price") {
      const price = parseWon(element.textContent ?? "");
      formatInPlace(element, price);
      if (price) update((draft) => setRowPrice(draft, id, price));
      return;
    }
    const text = oneLine(element.innerText, promoLimits[field]);
    if (!text) return;
    update((draft) => {
      if (field === "group") { const found = findGroup(draft, id); if (found) found.group.title = text; return; }
      const tab = findTab(draft, id);
      if (tab) tab[field] = text;
    });
  }
  function focus(event: FocusEvent<HTMLElement>) {
    setKept(children);
    if (field !== "price") return;
    const element = event.currentTarget;
    // After the click has placed its caret.
    setTimeout(() => element.ownerDocument.defaultView?.getSelection()?.selectAllChildren(element));
  }
  function blur(event: FocusEvent<HTMLElement>) {
    // An emptied 기간 line goes away; the other texts come back as they were.
    if (field === "note" && !oneLine(event.currentTarget.innerText)) update((draft) => { const tab = findTab(draft, id); if (tab) tab.note = ""; });
    setKept(null);
    setRound((value) => value + 1);
    commit();
  }
  function keyDown(event: KeyboardEvent<HTMLElement>) {
    const element = event.currentTarget;
    // This Enter only finishes the Korean letter being typed.
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") { event.preventDefault(); element.blur(); }
    if (event.key === "Tab" && field === "price") {
      event.preventDefault();
      const prices = [...element.closest("[data-tab]")?.querySelectorAll<HTMLElement>('[data-field="price"]') ?? []].filter((entry) => entry.getClientRects().length);
      const next = prices[prices.indexOf(element) + (event.shiftKey ? -1 : 1)];
      if (next) next.focus(); else element.blur();
    }
  }
  return <Tag key={round} className={className} data-field={field} data-id={id} contentEditable="plaintext-only" suppressContentEditableWarning spellCheck={false}
    onInput={input} onFocus={focus} onBlur={blur} onKeyDown={keyDown}
    // A space typed in a group's name must not fold the group.
    onKeyUp={(event) => { if (event.key === " ") event.preventDefault(); }}>{kept ?? children}</Tag>;
}

function Aid({ children, onPress }: { children: ReactNode; onPress: () => void }) {
  return <button type="button" className={styles.aid} data-aid onClick={(event) => { event.preventDefault(); onPress(); }}>{children}</button>;
}

export function PromoCanvas({ data, contact, phone, tabId, filters, selection, onTab, onFilter, onSelect, onNewRow, onNewGroup, update, commit }: {
  data: PromoData;
  contact: PromoContact;
  tabId: string;
  filters: Record<string, string>;
  selection: Selection | null;
  onTab: (tabId: string) => void;
  onFilter: (tabId: string, family: string) => void;
  onSelect: (selection: Selection | null) => void;
  onNewRow: (groupId: string) => void;
  onNewGroup: (tabId: string, at: number) => void;
} & Actions) {
  const [dragged, setDragged] = useState<string>();
  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDrag.current?.(), []);
  const actions = useMemo(() => ({ phone, update, commit }), [phone, update, commit]);

  function startDrag(event: PointerEvent<HTMLElement>, rowId: string) {
    event.preventDefault();
    const page = event.currentTarget.ownerDocument, view = page.defaultView;
    stopDrag.current?.();
    onSelect(null);
    setDragged(rowId);
    // The row itself moves in the page while it is dragged, so the pointer is
    // held by something that stays.
    page.documentElement.setPointerCapture(event.pointerId);
    page.documentElement.classList.add(styles.dragging);
    // The card the dragged one just passed: cards differ in height, so it can
    // still be under the pointer, and must be left before it counts again.
    let passed: Element | undefined;
    const moveRow = (from: number, to: number) =>
      flushSync(() => update((draft) => { const found = findRow(draft, rowId); if (found) move(found.group.rows, from, to); }));
    const moveTo = (step: globalThis.PointerEvent) => {
      const row = page.querySelector(`[data-row="${rowId}"]`);
      const rows = [...row?.parentElement?.children ?? []];
      if (row?.closest("[data-columns]")) {
        // Cards sit side by side: the dragged one takes the place of the one under the pointer.
        const over = page.elementsFromPoint(step.clientX, step.clientY).map((element) => element.closest("[data-row]"))
          .find((entry) => entry && entry !== row && entry.parentElement === row.parentElement) ?? undefined;
        if (over && over !== passed) moveRow(rows.indexOf(row), rows.indexOf(over));
        passed = over;
        return;
      }
      const shown = rows.filter((entry) => entry.getClientRects().length);
      const at = row ? shown.indexOf(row) : -1;
      for (const [neighbour, up] of [[shown[at - 1], true], [shown[at + 1], false]] as const) {
        if (at < 0 || !neighbour) continue;
        const { top, height } = neighbour.getBoundingClientRect();
        if (up ? step.clientY >= top + height / 2 : step.clientY <= top + height / 2) continue;
        const from = rows.indexOf(row!), to = rows.indexOf(neighbour);
        moveRow(from, to);
        return;
      }
    };
    const stop = () => {
      stopDrag.current = null;
      page.removeEventListener("pointermove", moveTo);
      page.removeEventListener("pointerup", stop);
      page.removeEventListener("pointercancel", stop);
      view?.removeEventListener("blur", stop);
      page.documentElement.classList.remove(styles.dragging);
      setDragged(undefined);
      commit();
    };
    stopDrag.current = stop;
    page.addEventListener("pointermove", moveTo);
    page.addEventListener("pointerup", stop);
    page.addEventListener("pointercancel", stop);
    view?.addEventListener("blur", stop);
  }

  const edit: PromoEdit = {
    Text: EditText,
    selectedRow: selection?.type === "row" ? selection.rowId : undefined,
    draggedRow: dragged,
    hero: (tab) => <Aid onPress={() => onSelect({ type: "tab", tabId: tab.id })}>사진, 탭 설정</Aid>,
    summary: (group) => <Aid onPress={() => onSelect({ type: "group", groupId: group.id })}>설정</Aid>,
    below: (tab, group, last) => <div className={styles.below} data-below>
      <Aid onPress={() => onNewRow(group.id)}>+ 시술 추가</Aid>
      {last ? <Aid onPress={() => onNewGroup(tab.id, tab.groups.length)}>+ 묶음 추가</Aid> : null}
    </div>,
    empty: (tab) => <div className={`${styles.below} ${styles.first}`}><Aid onPress={() => onNewGroup(tab.id, 0)}>+ 묶음 추가</Aid></div>,
    handle: (_group, row) => phone ? null : <button type="button" className={styles.handle} data-handle aria-label="끌어서 순서 바꾸기" title="끌어서 순서 바꾸기"
      tabIndex={-1} onPointerDown={(event) => startDrag(event, row.id)} />,
  };

  function click(event: MouseEvent<HTMLElement>) {
    const target = event.target as Element;
    if (target.closest("a")) event.preventDefault();
    if (target.closest("[data-handle], [data-aid]")) return;
    if (target.closest("nav button")) { onSelect(null); return; }
    const text = target.closest<HTMLElement>("[data-field]"), row = target.closest<HTMLElement>("[data-row]");
    if (text && !phone) { event.preventDefault(); onSelect(null); return; }
    if (text && !row) {
      event.preventDefault();
      const id = text.dataset.id ?? "";
      onSelect(text.dataset.field === "group" ? { type: "group", groupId: id } : { type: "tab", tabId: id });
      return;
    }
    if (row) {
      if (target.closest('[data-part="price"]') && !phone) { row.querySelector<HTMLElement>('[data-field="price"]')?.focus(); return; }
      const rowId = row.dataset.row ?? "", found = findRow(data, rowId);
      if (found) onSelect({ type: "row", groupId: found.group.id, rowId });
      return;
    }
    if (!target.closest("summary")) onSelect(null);
  }

  return <CanvasContext.Provider value={actions}>
    <div className={styles.canvas} onClick={click}>
      <PromoPage data={data} contact={contact} tabId={tabId} onTab={onTab} filters={filters} onFilter={onFilter} edit={edit} />
    </div>
  </CanvasContext.Provider>;
}
