"use client";

/* 프로모션 편집 (docs/mockups/promotion/04-promo-editor, 07-promo-editor-types). The page in the middle
   is PromoPage itself, drawn into an iframe so it has the patient's width. */

import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, useTransition, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { savePromoPage, uploadPromoPhoto } from "@/app/admin/promoActions";
import type { PromoContact } from "@/components/promo/PromoPage";
import { indexPromo, itemsLabel, promoPhotos, setRowPrice, type PromoData, type PromoLayout } from "@/lib/promo";
import { promoDiff } from "@/lib/promoDiff";
import { PROMO_CANVAS_ID, PROMO_FRAME_READY } from "./promoFrameIds";
import { PromoCanvas } from "./PromoCanvas";
import { ConfirmDialog, PricesDialog, SaveDialog, type Question } from "./PromoDialogs";
import { PromoPanel, type PhotoField } from "./PromoPanel";
import { commonItems, editorReducer, findGroup, findRow, findTab, newId, type Recipe, type Selection } from "./promoEditorState";
import { shrinkPhoto } from "./promoPhotoFile";
import styles from "./promoEditor.module.css";

const PHONE = "(max-width: 760px)";
const watchPhone = (notify: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
const isTyping = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;
  return Boolean(element?.isContentEditable || element?.matches?.("input, select, textarea"));
};
const LIST = "/admin/promotions";
/** Above this the page's header, tab and filter rows cover it. */
const UNDER_ROWS = 170;
const LAST_VISIBLE = "보이는 탭이 하나는 있어야 합니다";

export function PromoEditor({ initial, initialSavedAt, contact }: { initial: PromoData; initialSavedAt: string | null; contact: PromoContact }) {
  const [{ data, last, history }, dispatch] = useReducer(editorReducer, { data: initial, last: initial, history: [] });
  const [saved, setSaved] = useState({ data: initial, at: initialSavedAt });
  const [tabId, setTabId] = useState(initial.tabs[0].id);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [selection, setSelection] = useState<Selection | null>(null);
  const [freshName, setFreshName] = useState(false);
  const [view, setView] = useState<"pc" | "mobile">("pc");
  const [dialog, setDialog] = useState<"prices" | "save" | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [toast, setToast] = useState<{ text: string; undo: boolean } | null>(null);
  const [saveError, setSaveError] = useState("");
  const [saving, startSaving] = useTransition();
  const [uploading, setUploading] = useState<PhotoField | null>(null);
  const [canvas, setCanvas] = useState<HTMLElement | null>(null);
  const phone = useSyncExternalStore(watchPhone, () => window.matchMedia(PHONE).matches, () => false);
  const shell = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const panel = useRef<HTMLElement>(null);
  const toastBox = useRef<HTMLDivElement>(null);
  const showRow = useRef<string | null>(null);
  const leaving = useRef(false);

  const changes = useMemo(() => promoDiff(saved.data, data), [saved.data, data]);
  const first = saved.at === null;
  const dirty = changes.length > 0;
  const canUndo = history.length > 0 || data !== last;

  const update = useCallback((recipe: Recipe) => dispatch({ type: "update", recipe }), []);
  const commit = useCallback(() => dispatch({ type: "commit" }), []);
  const select = useCallback((next: Selection | null) => { setFreshName(false); setSelection(next); }, []);
  const say = useCallback((text: string, undo = false) => setToast({ text, undo }), []);
  const undo = useCallback(() => {
    dispatch({ type: "undo" });
    select(null);
    say("되돌렸습니다");
  }, [say, select]);

  // ---- The iframe ----
  useEffect(() => {
    const find = () => setCanvas(frame.current?.contentDocument?.getElementById(PROMO_CANVAS_ID) ?? null);
    const listen = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.source === frame.current?.contentWindow && event.data === PROMO_FRAME_READY) find();
    };
    window.addEventListener("message", listen);
    find();
    return () => window.removeEventListener("message", listen);
  }, []);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "z" && !isTyping(event.target)) {
        event.preventDefault();
        if (canUndo && !saving) undo();
      }
      if (event.key === "Escape") select(null);
    };
    const inside = canvas?.ownerDocument;
    window.addEventListener("keydown", keys);
    inside?.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("keydown", keys);
      inside?.removeEventListener("keydown", keys);
    };
  }, [canvas, canUndo, saving, select, undo]);

  // ---- Leaving with unsaved changes ----
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { if (!leaving.current) event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function leaveNow() {
    leaving.current = true;
    // The same full page load the link itself does.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(LIST);
  }
  function leave(event: MouseEvent) {
    if (!dirty || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    setQuestion({ title: "저장하지 않고 나갈까요?", text: "바뀐 내용이 사라집니다.", yes: "나가기", run: leaveNow });
  }

  // ---- Where the panel sits: beside the phone-sized page, otherwise below ----
  const place = useCallback((scroll: boolean) => {
    const box = panel.current, page = canvas?.ownerDocument, window_ = page?.defaultView, outer = frame.current;
    if (!box || !selection || !page || !window_ || !outer) return;
    const target = selection.type === "tab" ? page.querySelector(`[data-tab="${selection.tabId}"] [data-part="hero"]`)
      : selection.type === "row" ? page.querySelector(`[data-row="${selection.rowId}"]`)
      : page.querySelector(`[data-group="${selection.groupId}"] ${selection.type === "group" ? ":is(summary, [data-group-head])" : "[data-below]"}`)
        // A card tab's only group has no heading.
        ?? page.querySelector(`[data-group="${selection.groupId}"]`);
    if (!target) return;
    if (selection.type !== "group") target.closest("details")?.setAttribute("open", "");
    const rect = target.getBoundingClientRect();
    box.style.left = box.style.top = "";
    if (view === "mobile" && !phone) {
      const around = outer.getBoundingClientRect();
      if (scroll && (rect.top < UNDER_ROWS || rect.bottom > outer.clientHeight - 20)) window_.scrollBy(0, rect.top - 200);
      const { top } = target.getBoundingClientRect();
      box.style.left = `${Math.min(around.right + 22, window.innerWidth - box.offsetWidth - 14)}px`;
      box.style.top = `${Math.max(112, Math.min(around.top + top - 20, window.innerHeight - box.offsetHeight - 14))}px`;
      return;
    }
    const limit = outer.clientHeight - box.offsetHeight - (phone ? 14 : 32);
    if (scroll && selection.type !== "tab" && (rect.bottom > limit || rect.top < UNDER_ROWS)) window_.scrollBy(0, rect.bottom - limit);
  }, [canvas, phone, selection, view]);
  useLayoutEffect(() => place(true), [place, data]);
  useEffect(() => {
    const inside = canvas?.ownerDocument.defaultView;
    if (!inside || phone) return;
    const follow = () => place(false);
    inside.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    return () => { inside.removeEventListener("scroll", follow); window.removeEventListener("resize", follow); };
  }, [canvas, phone, place]);

  // The part of the screen the phone's keyboard leaves free.
  useEffect(() => {
    const viewport = window.visualViewport, element = shell.current;
    if (!viewport || !element || !phone) return;
    const measure = () => {
      element.style.setProperty("--free-top", `${viewport.offsetTop}px`);
      element.style.setProperty("--free-height", `${viewport.height}px`);
      element.style.setProperty("--keyboard", `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`);
    };
    measure();
    viewport.addEventListener("resize", measure);
    viewport.addEventListener("scroll", measure);
    return () => {
      viewport.removeEventListener("resize", measure);
      viewport.removeEventListener("scroll", measure);
      for (const name of ["--free-top", "--free-height", "--keyboard"]) element.style.removeProperty(name);
    };
  }, [phone]);

  // ---- Toast. A popover, so it also shows over an open dialog. ----
  useEffect(() => {
    const box = toastBox.current;
    if (!toast || !box) return;
    box.showPopover();
    const timer = setTimeout(() => setToast(null), toast.undo ? 6000 : 2200);
    return () => { clearTimeout(timer); if (box.matches(":popover-open")) box.hidePopover(); };
  }, [toast]);

  useEffect(() => {
    if (!showRow.current) return;
    canvas?.querySelector(`[data-row="${showRow.current}"]`)?.scrollIntoView({ block: "center" });
    showRow.current = null;
  }, [canvas, data]);

  // ---- Adding, copying and deleting ----
  function remove(recipe: Recipe) {
    select(null);
    update(recipe);
    commit();
    say("삭제했습니다", true);
  }
  function newTab() {
    const id = newId("c");
    update((draft) => { draft.tabs.push({ id, name: "새 탭", title: "새로운 이벤트", note: "", photo: promoPhotos[0], priceList: false, groups: [],
      layout: "card", columns: 2, photoPc: null, photoMobile: null, showDiscount: true, visible: true }); });
    commit();
    setTabId(id);
    setSelection({ type: "tab", tabId: id });
    setFreshName(true);
    canvas?.ownerDocument.defaultView?.scrollTo(0, 0);
  }
  function newGroup(tab: string, at: number) {
    const id = newId("s");
    setFilters({});
    update((draft) => { draft.tabs.find((entry) => entry.id === tab)?.groups.splice(at, 0, { id, title: "새 묶음", includedServices: [], rows: [] }); });
    commit();
    setSelection({ type: "group", groupId: id });
    setFreshName(true);
  }
  function newRow(groupId: string) {
    const found = findGroup(data, groupId);
    if (found) select({ type: "new", groupId, items: commonItems(found.group), price: 0, note: "", typed: false });
  }
  function addRow() {
    if (selection?.type !== "new") return;
    const { groupId, items, price, note } = selection, id = newId("r");
    setFilters({});
    update((draft) => {
      findGroup(draft, groupId)?.group.rows.push({ id, items, price, note });
      setRowPrice(draft, id, price);
    });
    commit();
    select(null);
    showRow.current = id;
    say("추가했습니다", true);
  }
  function copyRow(rowId: string) {
    const found = findRow(data, rowId), id = newId("r");
    if (!found) return;
    update((draft) => { const spot = findRow(draft, rowId); spot?.group.rows.splice(spot.at + 1, 0, { ...structuredClone(spot.row), id }); });
    commit();
    select({ type: "row", groupId: found.group.id, rowId: id });
    say("바로 아래에 복사했습니다", true);
  }
  function deleteRow(rowId: string) {
    const found = findRow(data, rowId);
    if (found) setQuestion({ title: "이 시술 구성을 삭제할까요?", text: itemsLabel(indexPromo(data), found.row.items), yes: "삭제",
      run: () => remove((draft) => { const spot = findRow(draft, rowId); spot?.group.rows.splice(spot.at, 1); }) });
  }
  function deleteGroup(groupId: string) {
    const found = findGroup(data, groupId);
    if (found) setQuestion({ title: "이 묶음을 삭제할까요?", text: `${found.group.title}, 시술 구성 ${found.group.rows.length}개가 함께 삭제됩니다.`, yes: "삭제",
      run: () => remove((draft) => { const spot = findGroup(draft, groupId); spot?.tab.groups.splice(spot.at, 1); }) });
  }
  function deleteTab(id: string) {
    const tab = data.tabs.find((entry) => entry.id === id);
    if (tab && !data.tabs.some((entry) => entry.visible && entry !== tab)) { say(LAST_VISIBLE); return; }
    if (tab) setQuestion({ title: "이 탭을 삭제할까요?", text: `${tab.name}, 안에 있는 묶음 ${tab.groups.length}개가 함께 삭제됩니다.`, yes: "삭제", run: () => {
      setTabId(data.tabs.find((entry) => entry.id !== id)?.id ?? "");
      remove((draft) => { draft.tabs = draft.tabs.filter((entry) => entry.id !== id); });
    } });
  }
  function setLayout(id: string, layout: PromoLayout) {
    update((draft) => { const tab = findTab(draft, id); if (tab) tab.layout = layout; });
    commit();
    canvas?.ownerDocument.defaultView?.scrollTo(0, 0);
  }
  function setVisible(id: string, visible: boolean) {
    if (!visible && !data.tabs.some((tab) => tab.visible && tab.id !== id)) { say(LAST_VISIBLE); return; }
    update((draft) => { const tab = findTab(draft, id); if (tab) tab.visible = visible; });
    commit();
  }
  async function setPhoto(id: string, field: PhotoField, file: File) {
    setUploading(field);
    try {
      const form = new FormData();
      form.set("photo", await shrinkPhoto(file), "photo.jpg");
      const result = await uploadPromoPhoto(form);
      if (!result.ok) { say(result.message); return; }
      update((draft) => { const tab = findTab(draft, id); if (tab) tab[field] = result.url; });
      commit();
    } catch {
      say("사진을 올리지 못했습니다. 다른 사진으로 다시 시도해 주세요.");
    } finally {
      setUploading(null);
    }
  }

  function save() {
    setSaveError("");
    startSaving(async () => {
      try {
        const result = await savePromoPage(data, saved.at);
        if (!result.ok) { setSaveError(result.message); return; }
        setSaved({ data, at: result.savedAt });
        setDialog(null);
        say("저장했습니다");
      } catch {
        setSaveError("저장하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.");
      }
    });
  }
  function open(next: "prices" | "save") {
    commit();
    select(null);
    setSaveError("");
    setDialog(next);
  }
  function show(next: "pc" | "mobile") {
    setView(next);
    select(null);
  }

  return <div ref={shell} className={styles.shell} data-view={view} data-promo-editor>
    <div className={styles.top}>
      <a href={LIST} onClick={leave}>‹ 프로모션 <span>편집</span></a>
      <div className={styles.views}>
        <button type="button" aria-pressed={view === "mobile"} onClick={() => show("mobile")}>모바일</button>
        <button type="button" aria-pressed={view === "pc"} onClick={() => show("pc")}>PC</button>
      </div>
      <div className={styles.tools}>
        <button type="button" className={styles.plain} disabled={!canUndo} onClick={undo}>되돌리기</button>
        <button type="button" className={styles.plain} onClick={() => open("prices")}>시술 금액</button>
        <button type="button" className={styles.main} disabled={!dirty && !first} onClick={() => open("save")}>저장하기{dirty ? ` ${changes.length}` : ""}</button>
      </div>
    </div>
    <div className={styles.tip}>
      <span><b>금액과 글자</b>를 누르면 바로 고칠 수 있습니다</span>
      <span><b>시술 이름</b>을 누르면 조합을 바꿀 수 있습니다</span>
    </div>
    <div className={styles.stage}><iframe ref={frame} title="프로모션 페이지" src="/admin/promo/frame" /></div>
    {canvas ? createPortal(<PromoCanvas data={data} contact={contact} phone={phone} tabId={tabId} filters={filters} selection={selection}
      onTab={setTabId} onFilter={(tab, family) => setFilters((before) => ({ ...before, [tab]: family }))}
      onSelect={select} onNewRow={newRow} onNewGroup={newGroup} update={update} commit={commit} />, canvas) : null}
    {selection ? <PromoPanel ref={panel} data={data} selection={selection} phone={phone} freshName={freshName} uploading={uploading} onSelect={select}
      update={update} commit={commit} onToast={say} onPhoto={setPhoto} onLayout={setLayout} onVisible={setVisible} onNewTab={newTab} onDeleteTab={deleteTab} onDeleteGroup={deleteGroup}
      onAddRow={addRow} onCopyRow={copyRow} onDeleteRow={deleteRow} /> : null}
    {dialog === "prices" ? <PricesDialog data={data} update={update} commit={commit} onAsk={setQuestion} onToast={say} onClose={() => setDialog(null)} /> : null}
    {dialog === "save" ? <SaveDialog changes={changes} first={first} saving={saving} error={saveError} onClose={() => setDialog(null)} onSave={save} /> : null}
    {question ? <ConfirmDialog question={question} onClose={() => setQuestion(null)} /> : null}
    <div ref={toastBox} className={styles.toast} role="status" popover="manual">{toast ? <>
      <span>{toast.text}</span>
      {toast.undo ? <button type="button" onClick={undo}>되돌리기</button> : null}
    </> : null}</div>
  </div>;
}
