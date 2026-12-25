"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { adminButtonClass } from "./index";
import styles from "./dialog.module.css";

export const dialogStyles = styles;

// Dialog buttons are the shared admin buttons (30-admin-ghost-01).
type ButtonTone = "pri" | "line" | "txt" | "del";
const toneVariant = { pri: "primary", line: "secondary", txt: "ghost", del: "danger" } as const;
export function dialogButton(tone: ButtonTone = "line", small = false) {
  return `${adminButtonClass(toneVariant[tone], small ? "sm" : "md")} ${styles.btn}`;
}

// Dialogs render into the admin root so they keep its fonts and colours even
// when opened from inside a menu or a table row.
function AdminPortal({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<Element | null>(null);
  useEffect(() => { setTarget(document.querySelector("[data-admin-root]") ?? document.body); }, []);
  return target ? createPortal(children, target) : null;
}

// A modal built on <dialog>: the browser traps focus, Esc closes it and the
// page behind becomes inert. Focus returns to the opener on close.
export function AdminDialog({ title, children, actions, onClose, size, sheet = true, closeButton = false, backdropClose = true, className, initialFocus }: {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  onClose: () => void;
  size?: "wide" | "xl";
  sheet?: boolean;
  closeButton?: boolean;
  /** False: a press outside does not close it (dragging can end there). */
  backdropClose?: boolean;
  className?: string;
  initialFocus?: "first" | "last";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    if (initialFocus) {
      const buttons = dialog.querySelectorAll<HTMLElement>(`.${styles.actions} button:not(:disabled)`);
      (initialFocus === "last" ? buttons[buttons.length - 1] : buttons[0])?.focus();
    }
    return () => { if (dialog.open) dialog.close(); opener?.focus?.({ preventScroll: true }); };
  }, [initialFocus]);
  return <dialog ref={ref} className={`${styles.dialog} ${className ?? ""}`} data-size={size} data-sheet={sheet ? "" : undefined} aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); close.current(); }}
    onClick={(event) => { if (backdropClose && event.target === ref.current) close.current(); }}>
    <span className={styles.handle} aria-hidden="true" />
    <div className={styles.head}><h2 id={titleId}>{title}</h2>{closeButton ? <button type="button" className={styles.close} aria-label="닫기" onClick={() => close.current()}>×</button> : null}</div>
    {children}
    {actions ? <div className={styles.actions}>{actions}</div> : null}
  </dialog>;
}

export type ConfirmOptions = {
  title: ReactNode;
  body?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
};

export function ConfirmDialog({ title, body, confirmLabel = "삭제", cancelLabel = "취소", tone = "danger", onConfirm, onCancel }: ConfirmOptions & { onConfirm: () => void; onCancel: () => void }) {
  return <AdminDialog title={title} onClose={onCancel} initialFocus="first" actions={<>
    <button type="button" className={dialogButton("line")} onClick={onCancel}>{cancelLabel}</button>
    <button type="button" className={dialogButton(tone === "danger" ? "del" : "pri")} onClick={onConfirm}>{confirmLabel}</button>
  </>}>{body ? <p>{body}</p> : null}</AdminDialog>;
}

// Promise-based replacement for window.confirm: render `element` once and
// await `confirm({...})` where the old code called window.confirm.
export function useConfirm(): [(options: ConfirmOptions) => Promise<boolean>, ReactNode] {
  const [request, setRequest] = useState<(ConfirmOptions & { resolve: (value: boolean) => void }) | null>(null);
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => setRequest({ ...options, resolve })), []);
  const finish = (value: boolean) => { request?.resolve(value); setRequest(null); };
  const element = request ? <AdminPortal><ConfirmDialog {...request} onConfirm={() => finish(true)} onCancel={() => finish(false)} /></AdminPortal> : null;
  return [confirm, element];
}

// Replacement for window.prompt: one text field inside the shared dialog.
export function PromptDialog({ title, label, initialValue = "", placeholder, confirmLabel = "확인", onSubmit, onCancel, extra }: {
  title: ReactNode; label: string; initialValue?: string; placeholder?: string; confirmLabel?: string;
  onSubmit: (value: string) => void; onCancel: () => void; extra?: ReactNode;
}) {
  const [value, setValue] = useState(initialValue);
  const id = useId();
  return <AdminDialog title={title} onClose={onCancel} actions={<>
    <button type="button" className={dialogButton("line")} onClick={onCancel}>취소</button>
    <button type="submit" form={`${id}-form`} className={dialogButton("pri")}>{confirmLabel}</button>
  </>}>
    <form id={`${id}-form`} onSubmit={(event) => { event.preventDefault(); onSubmit(value); }} style={{ marginTop: 18 }}>
      <label htmlFor={id} style={{ display: "block", marginBottom: 8, fontSize: 14, fontWeight: 700 }}>{label}</label>
      <input id={id} autoFocus value={value} placeholder={placeholder} onChange={(event) => setValue(event.target.value)}
        style={{ width: "100%", height: 44, padding: "0 14px", border: "1px solid #D8CCBF", borderRadius: 9, font: "inherit", fontSize: 15, boxSizing: "border-box" }} />
      {extra}
    </form>
  </AdminDialog>;
}
