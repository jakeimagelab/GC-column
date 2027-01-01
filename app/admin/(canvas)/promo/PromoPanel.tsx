"use client";

/* The panel for what was pressed on the page: 사진·탭 설정, 묶음 설정, 시술 구성.
   On a phone it opens from the bottom. */

import { Fragment, useEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { montserratSemibold } from "@/app/fonts";
import {
  discountOf, formatWon, indexPromo, isDefaultPhoto, isOptionItem, itemTreatment, listPrice, PROMO_MAX_TABS, PROMO_PLAIN_DOT, promoLimits, promoPhotos, promoPhotoSrc,
  setRowPrice, type PromoData, type PromoItem,
} from "@/lib/promo";
import { MoneyField, TextField } from "./PromoFields";
import { findGroup, findRow, findTab, move, setRowItems, toggleItem, type Recipe, type Selection } from "./promoEditorState";
import styles from "./promoEditor.module.css";

const DISCOUNTS = [10, 15, 20];

export function PromoPanel({ ref, data, selection, phone, freshName, uploading, onSelect, update, commit, onToast, onPhoto, onNewTab, onDeleteTab, onDeleteGroup, onAddRow, onCopyRow, onDeleteRow }: {
  ref: Ref<HTMLElement>;
  data: PromoData;
  selection: Selection;
  phone: boolean;
  /** A tab or group just made: its name is ready to be typed over. */
  freshName: boolean;
  uploading: boolean;
  onSelect: (selection: Selection | null) => void;
  update: (recipe: Recipe) => void;
  commit: () => void;
  onToast: (text: string) => void;
  onPhoto: (tabId: string, file: File) => void;
  onNewTab: () => void;
  onDeleteTab: (tabId: string) => void;
  onDeleteGroup: (groupId: string) => void;
  onAddRow: () => void;
  onCopyRow: (rowId: string) => void;
  onDeleteRow: (rowId: string) => void;
}) {
  const firstName = useRef<HTMLInputElement>(null);
  const key = selection.type === "tab" ? selection.tabId : selection.type === "row" ? selection.rowId : selection.groupId;
  useEffect(() => { if (freshName) firstName.current?.select(); }, [freshName, key]);
  const close = () => onSelect(null);
  const change = (recipe: Recipe) => { update(recipe); commit(); };

  function shell(title: string, kind: string, body: ReactNode, actions: ReactNode) {
    // Enter finishes: the new row is added, otherwise the panel closes.
    const enter = (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== "Enter" || event.nativeEvent.isComposing || !(event.target as Element).matches(`.${styles.input}`)) return;
      event.preventDefault();
      const add = event.currentTarget.querySelector<HTMLButtonElement>("[data-add]");
      (event.target as HTMLElement).blur();
      if (!add) close(); else if (!add.disabled) add.click();
    };
    return <section ref={ref} className={`${styles.panel} ${kind}`} aria-label={title} onKeyDown={enter} data-panel={selection.type} key={`${selection.type}-${key}`}>
      <h2>{title}<button type="button" aria-label="닫기" onClick={close}>×</button></h2>
      {body}
      <div className={styles.actions}>{actions}</div>
    </section>;
  }

  if (selection.type === "tab") {
    const tab = findTab(data, selection.tabId);
    if (!tab) return null;
    const own = !isDefaultPhoto(tab.photo);
    const set = (field: "name" | "title" | "note") => (text: string) => update((draft) => { const found = findTab(draft, tab.id); if (found) found[field] = text; });
    return shell("사진, 탭 설정", styles.heroPanel, <>
      <p className={styles.label}>맨 위 사진</p>
      <div className={styles.photos}>
        {promoPhotos.map((photo, position) => <button type="button" key={photo} aria-label={`병원 사진 ${position + 1}`} aria-pressed={tab.photo === photo}
          style={{ backgroundImage: `url("${promoPhotoSrc(photo)}")` }}
          onClick={() => change((draft) => { const found = findTab(draft, tab.id); if (found) found.photo = photo; })} />)}
        <label data-on={own || undefined} style={own ? { backgroundImage: `url("${tab.photo}")` } : undefined}>
          {uploading ? "올리는 중" : own ? null : <>내 사진<br />올리기</>}
          <input type="file" aria-label="내 사진 올리기" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading}
            onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) onPhoto(tab.id, file); }} />
        </label>
      </div>
      <label className={styles.label} htmlFor="promo-tab-name">탭 이름</label>
      <TextField ref={firstName} id="promo-tab-name" className={styles.input} maxLength={promoLimits.tabName} value={tab.name} onText={set("name")} onDone={commit} />
      <label className={styles.label} htmlFor="promo-tab-title">제목</label>
      <TextField id="promo-tab-title" className={styles.input} maxLength={promoLimits.title} value={tab.title} onText={set("title")} onDone={commit} />
      <label className={styles.label} htmlFor="promo-tab-note">기간, 안내 문구</label>
      <TextField id="promo-tab-note" className={styles.input} maxLength={promoLimits.note} value={tab.note} allowEmpty onText={set("note")} onDone={commit} />
    </>, <>
      <button type="button" className={styles.plain} disabled={data.tabs.length >= PROMO_MAX_TABS} onClick={onNewTab}>새 탭</button>
      <button type="button" className={`${styles.plain} ${styles.delete}`} disabled={data.tabs.length < 2} onClick={() => onDeleteTab(tab.id)}>탭 삭제</button>
      <button type="button" className={styles.main} onClick={close}>완료</button>
    </>);
  }

  const place = findGroup(data, selection.groupId);
  if (!place) return null;
  const { tab, group, at } = place;

  if (selection.type === "group") {
    const shift = (step: number) => change((draft) => { const found = findGroup(draft, group.id); if (found) move(found.tab.groups, found.at, found.at + step); });
    return shell("묶음 설정", "", <>
      <label className={styles.label} htmlFor="promo-group-name">이름</label>
      <TextField ref={firstName} id="promo-group-name" className={styles.input} maxLength={promoLimits.group} value={group.title} onDone={commit}
        onText={(text) => update((draft) => { const found = findGroup(draft, group.id); if (found) found.group.title = text; })} />
      <p className={styles.label}>모두에게 포함되는 서비스</p>
      <div className={styles.chips}>{data.services.map(({ id, name }) => <button type="button" key={id} aria-pressed={group.includedServices.includes(id)}
        onClick={() => change((draft) => {
          const found = findGroup(draft, group.id)?.group;
          if (found) found.includedServices = found.includedServices.includes(id) ? found.includedServices.filter((entry) => entry !== id) : [...found.includedServices, id];
        })}>{name}</button>)}</div>
    </>, <>
      <button type="button" className={styles.plain} disabled={!at} onClick={() => shift(-1)}>위로</button>
      <button type="button" className={styles.plain} disabled={at === tab.groups.length - 1} onClick={() => shift(1)}>아래로</button>
      <button type="button" className={`${styles.plain} ${styles.delete}`} onClick={() => onDeleteGroup(group.id)}>삭제</button>
      <button type="button" className={styles.main} onClick={close}>완료</button>
    </>);
  }

  const index = indexPromo(data);
  const row = selection.type === "row" ? findRow(data, selection.rowId)?.row : undefined;
  if (selection.type === "row" && !row) return null;
  const { items, price, note } = row ?? selection as Extract<Selection, { type: "new" }>;
  const list = listPrice(index, items), discount = discountOf(list, price);
  const hasTreatment = items.some(isOptionItem);
  const setItems = (next: PromoItem[]) => {
    if (row && !next.some(isOptionItem)) { onToast("시술은 하나 이상 있어야 합니다"); return; }
    if (row) change((draft) => setRowItems(draft, row.id, next));
    else if (selection.type === "new") onSelect({ ...selection, items: next, price: selection.typed ? price : listPrice(index, next) });
  };
  const setPrice = (next: number) => {
    if (row) { if (next) update((draft) => setRowPrice(draft, row.id, next)); }
    else if (selection.type === "new") onSelect({ ...selection, price: next, typed: true });
  };
  const setNote = (text: string) => {
    if (row) update((draft) => { const found = findRow(draft, row.id); if (found) found.row.note = text; });
    else if (selection.type === "new") onSelect({ ...selection, note: text });
  };
  const treatmentChips = (kind: "lifting" | "other") => <div className={styles.chips}>{data.treatments.filter((entry) => entry.kind === kind).map((treatment) =>
    <button type="button" key={treatment.id} aria-pressed={items.some((item) => itemTreatment(index, item)?.id === treatment.id)}
      onClick={() => setItems(toggleItem(data, items, { treatment: treatment.id }))}>
      <i style={{ "--c": treatment.color ?? PROMO_PLAIN_DOT } as CSSProperties} aria-hidden="true" />{treatment.name}
    </button>)}</div>;
  const rowAt = row ? group.rows.indexOf(row) : -1;
  const shift = (step: number) => change((draft) => { const found = row && findRow(draft, row.id); if (found) move(found.group.rows, found.at, found.at + step); });

  return shell(row ? "시술 구성" : "시술 추가", `${styles.rowPanel} ${row ? "" : styles.newPanel}`, <div className={styles.grid}>
    <div className={styles.pick}>
      <div className={styles.picked}>
        {items.length ? items.map((item, position) => {
          const treatment = itemTreatment(index, item);
          const name = treatment?.name ?? (isOptionItem(item) ? "" : index.services.get(item.service)?.name ?? "");
          return <Fragment key={isOptionItem(item) ? item.option : item.service}>
            {position ? <em>+</em> : null}
            <div className={styles.item}>
              {name}
              {isOptionItem(item) && treatment ? treatment.options.length > 1
                ? <select aria-label={`${name} 용량`} value={item.option} onChange={(event) => setItems(items.map((entry) => entry === item ? { option: event.target.value } : entry))}>
                  {treatment.options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                </select> : ` ${treatment.options[0].label}` : null}
              <button type="button" aria-label={`${name} 빼기`} onClick={() => setItems(items.filter((entry) => entry !== item))}>×</button>
            </div>
          </Fragment>;
        }) : <p className={styles.none}>아래에서 묶을 시술을 눌러 주세요.</p>}
      </div>
      <p className={styles.label}>리프팅</p>{treatmentChips("lifting")}
      <p className={styles.label}>스킨부스터, 그 외</p>{treatmentChips("other")}
      <p className={styles.label}>함께 드리는 서비스</p>
      <div className={styles.chips}>{data.services.map(({ id, name }) => <button type="button" key={id} aria-pressed={items.some((item) => !isOptionItem(item) && item.service === id)}
        onClick={() => setItems(toggleItem(data, items, { service: id }))}>{name}</button>)}</div>
    </div>
    <div className={styles.priceBox}>
      <p className={styles.label}>{tab.priceList ? "단일 금액" : "이벤트 금액"}</p>
      <div className={styles.price} style={montserratSemibold.style}>
        <MoneyField className={styles.input} aria-label="금액" placeholder="0" value={price} onPrice={setPrice} onDone={commit} /><span>원</span>
      </div>
      <p className={styles.sum}>{!hasTreatment ? null : !list ? "단일 금액이 없는 시술이 있어 할인율은 표시하지 않습니다."
        : <>따로 받을 때 {formatWon(list)}원{discount ? <>, <b>{discount.percent}% 할인</b></> : null}</>}</p>
      {list && !tab.priceList ? <div className={styles.discounts}>{DISCOUNTS.map((percent) => <button type="button" key={percent} onClick={() => {
        // 정가에서 할인한 뒤 만 원 단위로 내림
        setPrice(Math.floor(list * (100 - percent) / 1_000_000) * 10_000);
        commit();
      }}>{percent}% 할인</button>)}</div> : null}
    </div>
    <div>
      <label className={styles.label} htmlFor="promo-row-note">짧은 설명 (없어도 됩니다)</label>
      <TextField id="promo-row-note" className={styles.input} maxLength={promoLimits.note} placeholder="예: 이중턱, 턱라인" value={note} allowEmpty onText={setNote} onDone={commit} />
    </div>
  </div>, row ? <>
    {phone ? <>
      <button type="button" className={styles.plain} disabled={!rowAt} onClick={() => shift(-1)}>위로</button>
      <button type="button" className={styles.plain} disabled={rowAt === group.rows.length - 1} onClick={() => shift(1)}>아래로</button>
    </> : null}
    <button type="button" className={styles.plain} onClick={() => onCopyRow(row.id)}>복사</button>
    <button type="button" className={`${styles.plain} ${styles.delete}`} onClick={() => onDeleteRow(row.id)}>삭제</button>
    <button type="button" className={styles.main} onClick={close}>완료</button>
  </> : <button type="button" className={styles.main} data-add disabled={!hasTreatment || !price} onClick={onAddRow}>추가하기</button>);
}
