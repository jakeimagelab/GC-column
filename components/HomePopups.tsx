"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { defaultPopupPosition, MAX_DESKTOP_POPUPS, popupSeoulDay, type HomePopup } from "@/lib/popups";
import styles from "./HomePopups.module.css";

const storageKey = "glory.homePopups.hiddenOn";
const mobileStorageKey = `${storageKey}.mobile`;
const mobileQuery = "(max-width: 767px)";

function subscribeToMobileLayout(onChange: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function PopupMedia({ popup, mobile, onFollow, active = true }: {
  popup: HomePopup;
  mobile?: boolean;
  onFollow?: () => void;
  active?: boolean;
}) {
  const source = (mobile && popup.image_mobile) || popup.image_pc;
  // The uploaded WebP is already optimized and its canvas preserves the full artwork.
  // eslint-disable-next-line @next/next/no-img-element
  const image = <img src={source} alt={popup.alt_text} draggable={false} />;
  if (!popup.link_url || !onFollow) return <div className={styles.media}>{image}</div>;
  return <a className={styles.media} href={popup.link_url} onClick={onFollow} tabIndex={active ? undefined : -1}
    target={popup.open_in_new_tab ? "_blank" : undefined} rel={popup.open_in_new_tab ? "noopener noreferrer" : undefined}>
    {image}
  </a>;
}

function PopupFooter({ onClose, onHideToday }: { onClose?: () => void; onHideToday?: () => void }) {
  return <div className={styles.footer}>
    <button type="button" onClick={onHideToday} disabled={!onHideToday}>오늘 하루 보지 않기</button>
    <button type="button" onClick={onClose} disabled={!onClose} data-popup-close>닫기</button>
  </div>;
}

export function PopupWindows({ popups, hidden, onClose, onHideToday, editHandle }: {
  popups: HomePopup[];
  hidden?: ReadonlySet<string>;
  onClose?: (id: string) => void;
  onHideToday?: (id: string) => void;
  editHandle?: (popup: HomePopup) => ReactNode;
}) {
  const windows = popups.slice(0, MAX_DESKTOP_POPUPS);
  return <div className={styles.viewport} data-popup-device="desktop">
    <div className={styles.windows} style={{ "--popup-count": windows.length } as CSSProperties}>
      {windows.map((popup) => {
        const { x, y } = popup.position?.desktop ?? defaultPopupPosition.desktop;
        const coordinates = { "--popup-x": `${x}%`, "--popup-y": `${y}%` } as CSSProperties;
        const close = onClose ? () => onClose(popup.id) : undefined;
        return <div className={styles.slot} key={popup.id} style={coordinates} data-popup-slot>
          {hidden?.has(popup.id) ? null : <section className={styles.window} aria-label={popup.alt_text} data-popup-window={popup.id}>
            {editHandle?.(popup)}
            <PopupMedia popup={popup} onFollow={close} />
            <PopupFooter onClose={close} onHideToday={onHideToday ? () => onHideToday(popup.id) : undefined} />
          </section>}
        </div>;
      })}
    </div>
  </div>;
}

export function PopupSlides({ popups, selectedId, onSelect, onClose, onHideToday }: {
  popups: HomePopup[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  onClose?: () => void;
  onHideToday?: () => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const [currentId, setCurrentId] = useState<string>();
  const selectedIndex = Math.max(0, popups.findIndex(({ id }) => id === (selectedId ?? currentId)));

  useEffect(() => {
    const node = strip.current;
    if (node && node.clientWidth && Math.round(node.scrollLeft / node.clientWidth) !== selectedIndex) {
      node.scrollLeft = selectedIndex * node.clientWidth;
    }
  }, [selectedIndex]);

  function select(index: number) {
    const popup = popups[(index + popups.length) % popups.length];
    if (!popup) return;
    if (onSelect) onSelect(popup.id);
    else setCurrentId(popup.id);
  }

  if (!popups.length) return null;
  return <section className={styles.sheet} aria-label="공지 팝업 슬라이드" data-popup-panel
    onKeyDown={(event) => {
      if (popups.length < 2 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
      event.preventDefault();
      select(selectedIndex + (event.key === "ArrowLeft" ? -1 : 1));
    }}>
    <div ref={strip} className={styles.slideStrip} onScroll={(event) => {
      const { scrollLeft, clientWidth } = event.currentTarget;
      const index = Math.round(scrollLeft / clientWidth);
      if (index !== selectedIndex && index >= 0 && index < popups.length) select(index);
    }}>
      {popups.map((popup, index) => <div className={styles.slide} key={popup.id} aria-hidden={index !== selectedIndex}>
        <PopupMedia popup={popup} mobile onFollow={onClose} active={index === selectedIndex} />
      </div>)}
    </div>
    {popups.length > 1 ? <div className={styles.slideControls}>
      <button type="button" aria-label="이전 팝업" onClick={() => select(selectedIndex - 1)}><ChevronLeftIcon aria-hidden="true" /></button>
      <div className={styles.dots} role="group" aria-label="팝업 선택">
        {popups.map((popup, index) => <button type="button" key={popup.id} aria-label={`${index + 1}번 팝업`}
          aria-current={index === selectedIndex ? "true" : undefined} onClick={() => select(index)}><span /></button>)}
      </div>
      <button type="button" aria-label="다음 팝업" onClick={() => select(selectedIndex + 1)}><ChevronRightIcon aria-hidden="true" /></button>
    </div> : null}
    <span className={styles.srOnly} aria-live="polite">{selectedIndex + 1} / {popups.length} · {popups[selectedIndex].alt_text}</span>
    <PopupFooter onClose={onClose} onHideToday={onHideToday} />
  </section>;
}

export function HomePopups({ popups }: { popups: HomePopup[] }) {
  const mobile = useSyncExternalStore(subscribeToMobileLayout, () => window.matchMedia(mobileQuery).matches, () => false);
  const dialog = useRef<HTMLDialogElement>(null);
  const dismissed = useRef(false);
  const closedWindows = useRef(new Set<string>());
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    const modal = dialog.current;
    if (!modal || !popups.length || window.frameElement?.hasAttribute("data-popup-preview")) return;
    let restore: (() => void) | undefined;
    const release = () => { restore?.(); restore = undefined; };
    const onClose = () => {
      dismissed.current = true;
      release();
    };
    const timer = window.setTimeout(() => {
      if (dismissed.current) return;
      const suppressed = new Set(closedWindows.current);
      try {
        const today = popupSeoulDay();
        if (localStorage.getItem(storageKey) === today || (mobile && localStorage.getItem(mobileStorageKey) === today)) return;
        for (const { id } of popups) {
          if (localStorage.getItem(`${storageKey}.${id}`) === today) suppressed.add(id);
        }
      } catch {
        // Allow the popups without persisted dismissal when storage is unavailable.
      }
      const applicable = mobile ? popups : popups.slice(0, MAX_DESKTOP_POPUPS);
      if (applicable.every(({ id }) => suppressed.has(id)) || document.querySelector("dialog[open]")) return;
      setHidden(suppressed);
      const previousFocus = document.activeElement;
      const previousOverflow = document.body.style.overflow;
      modal.showModal();
      document.body.style.overflow = "hidden";
      restore = () => {
        document.body.style.overflow = previousOverflow;
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
      };
    }, 600);
    modal.addEventListener("close", onClose);
    return () => {
      window.clearTimeout(timer);
      modal.removeEventListener("close", onClose);
      if (modal.open) modal.close();
      release();
    };
  }, [mobile, popups]);

  useEffect(() => {
    const modal = dialog.current;
    if (modal?.open) modal.querySelector<HTMLElement>("[data-popup-close]")?.focus({ preventScroll: true });
  }, [hidden]);

  const dismiss = () => dialog.current?.close();

  function closeWindow(id: string, remember = false) {
    if (remember) {
      try { localStorage.setItem(`${storageKey}.${id}`, popupSeoulDay()); } catch { /* Close without persisting. */ }
    }
    closedWindows.current.add(id);
    const next = new Set(hidden).add(id);
    setHidden(next);
    if (popups.slice(0, MAX_DESKTOP_POPUPS).every((popup) => next.has(popup.id))) dismiss();
  }

  function handleKeyboard(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "Escape" && !mobile) {
      const current = document.activeElement?.closest<HTMLElement>("[data-popup-window]");
      if (current?.dataset.popupWindow) {
        event.preventDefault();
        closeWindow(current.dataset.popupWindow);
      }
      return;
    }
    if (event.key !== "Tab") return;
    const items = event.currentTarget.querySelectorAll<HTMLElement>('a[href]:not([tabindex="-1"]), button:not([disabled])');
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  if (!popups.length) return null;
  return <dialog ref={dialog} className={styles.dialog} aria-label="글로리의원 공지 팝업" aria-modal="true"
    onKeyDown={handleKeyboard} onClick={(event) => {
      if (!(event.target instanceof Element) || !event.target.closest("[data-popup-window], [data-popup-panel]")) dismiss();
    }}>
    {mobile ? <PopupSlides popups={popups.filter(({ id }) => !hidden.has(id))} onClose={dismiss} onHideToday={() => {
      try { localStorage.setItem(mobileStorageKey, popupSeoulDay()); } catch { /* Close without persisting. */ }
      dismiss();
    }} /> : <PopupWindows popups={popups} hidden={hidden} onClose={closeWindow} onHideToday={(id) => closeWindow(id, true)} />}
  </dialog>;
}
