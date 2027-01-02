"use client";

import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { indexPromo, optionUses, priceListOption, promoLimits, promoRows, serviceUses, setOptionPrice, type PromoData } from "@/lib/promo";
import type { PromoChange } from "@/lib/promoDiff";
import { MoneyField, TextField } from "./PromoFields";
import { newId, type Recipe } from "./promoEditorState";
import styles from "./promoEditor.module.css";

function Modal({ className, label, busy = false, onClose, children }: { className: string; label: string; busy?: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} className={`${styles.dialog} ${className}`} aria-label={label}
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>{children}</dialog>;
}

export type Question = { title: string; text: string; yes: string; run: () => void };

export function ConfirmDialog({ question, onClose }: { question: Question; onClose: () => void }) {
  return <Modal className={styles.confirm} label={question.title} onClose={onClose}>
    <h2>{question.title}</h2>
    <p>{question.text}</p>
    <div className={styles.foot}>
      <button type="button" className={styles.plain} onClick={onClose}>취소</button>
      <button type="button" className={`${styles.plain} ${styles.delete}`} onClick={() => { onClose(); question.run(); }}>{question.yes}</button>
    </div>
  </Modal>;
}

export function SaveDialog({ changes, first, saving, error, onClose, onSave }: {
  changes: PromoChange[]; first: boolean; saving: boolean; error: string; onClose: () => void; onSave: () => void;
}) {
  return <Modal className={styles.changes} label="이렇게 바뀝니다" busy={saving} onClose={onClose}>
    <h2>이렇게 바뀝니다</h2>
    <ul>
      {first ? <li><b>처음 저장합니다</b></li> : null}
      {changes.map(({ name, label, before, after, warnings }, position) => <li key={position}>
        <span>{name}</span>
        {before === undefined ? <><b>{label}</b>{after ? ` ${after}` : null}</> : <><s>{before}</s> → <b>{after}</b></>}
        {warnings.map((warning) => <u key={warning}>{warning}</u>)}
      </li>)}
    </ul>
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    <div className={styles.foot}>
      <button type="button" className={styles.plain} disabled={saving} onClick={onClose}>더 고치기</button>
      <button type="button" className={styles.main} disabled={saving} onClick={onSave}>{saving ? "저장 중…" : "저장하기"}</button>
    </div>
  </Modal>;
}

/** 시술 금액: every single price, size, treatment and service in one table. */
export function PricesDialog({ data, update, commit, onAsk, onToast, onClose }: {
  data: PromoData;
  update: (recipe: Recipe) => void;
  commit: () => void;
  onAsk: (question: Question) => void;
  onToast: (text: string) => void;
  onClose: () => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const focusLast = useRef<string | null>(null);
  useEffect(() => {
    if (!focusLast.current) return;
    body.current?.querySelector<HTMLInputElement>(`[data-size="${focusLast.current}"]`)?.focus();
    focusLast.current = null;
  });

  function close() {
    // A size that was added but never filled in is dropped.
    update((draft) => {
      for (const treatment of draft.treatments) {
        const kept = treatment.options.filter((option) => option.label || option.price || optionUses(draft, option.id));
        if (kept.length) treatment.options = kept;
      }
    });
    commit();
    onClose();
  }
  function setPrice(optionId: string, price: number) {
    // A price shown in the price list cannot be emptied; the field gets it back.
    if (!price && [...promoRows(data)].some(({ tab, row }) => priceListOption(tab, row) === optionId)) return;
    update((draft) => setOptionPrice(draft, optionId, price));
  }
  function addSize(treatmentId: string) {
    const id = newId("o");
    focusLast.current = id;
    update((draft) => { draft.treatments.find((entry) => entry.id === treatmentId)?.options.push({ id, label: "", price: null }); });
  }
  function removeSize(optionId: string) {
    const found = indexPromo(data).options.get(optionId), uses = optionUses(data, optionId);
    if (!found) return;
    if (uses) { onToast(`이벤트 ${uses}곳에서 쓰고 있어 삭제할 수 없습니다`); return; }
    const run = () => {
      update((draft) => {
        const treatment = draft.treatments.find((entry) => entry.id === found.treatment.id);
        if (!treatment) return;
        treatment.options = treatment.options.filter((option) => option.id !== optionId);
        if (!treatment.options.length) draft.treatments = draft.treatments.filter((entry) => entry !== treatment);
      });
      commit();
    };
    const { label, price } = found.option;
    // An empty size that was just added has nothing to lose.
    if (!label && !price && found.treatment.options.length > 1) run();
    else onAsk({ title: "이 금액을 삭제할까요?", text: `${found.treatment.name} ${label}`.trim(), yes: "삭제", run });
  }
  function removeService(id: string, name: string) {
    const uses = serviceUses(data, id);
    if (uses) { onToast(`이벤트 ${uses}곳에서 쓰고 있어 삭제할 수 없습니다`); return; }
    onAsk({ title: "이 서비스를 삭제할까요?", text: name, yes: "삭제", run: () => {
      update((draft) => { draft.services = draft.services.filter((service) => service.id !== id); });
      commit();
    } });
  }
  function add(event: FormEvent<HTMLFormElement>, kind: "treatment" | "service") {
    event.preventDefault();
    const input = event.currentTarget.querySelector("input"), name = input?.value.trim();
    if (!input || !name) return;
    if ([...data.treatments, ...data.services].some((entry) => entry.name === name)) { onToast("이미 있는 이름입니다"); return; }
    input.value = "";
    if (kind === "service") update((draft) => { draft.services.push({ id: newId("v"), name }); });
    else {
      const option = newId("o");
      focusLast.current = option;
      update((draft) => { draft.treatments.push({ id: newId("t"), name, kind: "other", family: name, color: null, chipText: null, onDark: null, options: [{ id: option, label: "", price: null }] }); });
    }
    commit();
  }

  return <Modal className={styles.prices} label="시술 금액" onClose={close}>
    <header><h2>시술 금액</h2><p>여기서 고치면 모든 이벤트의 <br className={styles.phoneOnly} />정가와 할인율이 함께 바뀝니다.</p></header>
    <div ref={body} className={styles.table}>
      {data.treatments.map((treatment) => <div className={styles.line} key={treatment.id} data-treatment={treatment.id}>
        <b>{treatment.name}</b>
        <div className={styles.sizes}>
          {treatment.options.map((option) => <span key={option.id}>
            <TextField data-size={option.id} aria-label={`${treatment.name} 용량`} placeholder="용량" maxLength={promoLimits.option} value={option.label} allowEmpty onDone={commit}
              onText={(text) => update((draft) => { const found = indexPromo(draft).options.get(option.id); if (found) found.option.label = text; })} />
            <MoneyField data-price={option.id} aria-label={`${treatment.name} ${option.label} 금액`} placeholder="금액" value={option.price}
              onPrice={(price) => setPrice(option.id, price)} onDone={commit} /><em>원</em>
            <button type="button" aria-label={`${treatment.name} ${option.label} 삭제`} onClick={() => removeSize(option.id)}>×</button>
          </span>)}
          <button type="button" onClick={() => addSize(treatment.id)}>+ 용량</button>
        </div>
      </div>)}
      <form className={styles.add} onSubmit={(event) => add(event, "treatment")}>
        <input className={styles.input} placeholder="새 시술 이름" aria-label="새 시술 이름" maxLength={promoLimits.name} /><button>+ 시술 추가</button>
      </form>
      <div className={styles.line}>
        <b>서비스</b>
        <div className={styles.sizes}>{data.services.map(({ id, name }) => <span key={id} className={styles.service}>{name}
          <button type="button" aria-label={`${name} 삭제`} onClick={() => removeService(id, name)}>×</button></span>)}</div>
      </div>
      <form className={styles.add} onSubmit={(event) => add(event, "service")}>
        <input className={styles.input} placeholder="새 서비스 이름" aria-label="새 서비스 이름" maxLength={promoLimits.name} /><button>+ 서비스 추가</button>
      </form>
    </div>
    <div className={styles.foot}><button type="button" className={styles.main} onClick={close}>완료</button></div>
  </Modal>;
}
