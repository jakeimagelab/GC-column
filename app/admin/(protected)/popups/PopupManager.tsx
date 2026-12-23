"use client";

import { useEffect, useRef, useState, useTransition, type ChangeEvent, type FormEvent } from "react";
import { AdminButton, AdminInput, AdminLabel, AdminSelect, PageHeader, SectionTitle, StatusBadge, adminButtonClass } from "@/app/admin/ui";
import { useConfirm } from "@/app/admin/ui/AdminDialog";
import { changePopup, savePopup } from "@/app/admin/popupActions";
import {
  MAX_DESKTOP_POPUPS, MAX_HOME_POPUPS, POPUP_AD_NOTICE, popupDateInput, popupImageSource, popupLink, popupStatus,
  type PopupRow,
} from "@/lib/popups";
import { PopupLayoutEditor } from "./PopupLayoutEditor";
import styles from "./popups.module.css";

const statusLabels = { live: "노출 중", scheduled: "예약", ended: "종료", off: "꺼짐" };
const imageTypes = "image/jpeg,image/png,image/webp,image/avif";
type Command = "toggle" | "up" | "down" | "delete";
type PromotionChoice = { slug: string; title: string; active: boolean };

function displayPeriod(row: PopupRow) {
  const start = popupDateInput(row.starts_at);
  const end = popupDateInput(row.ends_at, true);
  if (!start && !end) return "상시";
  const short = (value: string) => value.slice(5).replace("-", ".");
  return [start ? short(start) : "", end ? short(end) : ""].join(" ~ ").trim();
}

function Thumbnail({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  // These images are already resized and encoded during upload. The form can also show a local file.
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={alt} className={className} /> : <span className={className}>이미지 없음</span>;
}

async function prepareFile(file: File) {
  const maxBytes = Math.floor(1.65 * 1024 * 1024);
  if (file.size <= maxBytes) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image canvas unavailable");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const webp = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
    if (!webp || webp.type !== "image/webp" || webp.size > maxBytes) throw new Error("Image exceeds upload limit");
    return new File([webp], "popup.webp", { type: "image/webp" });
  } finally {
    bitmap.close();
  }
}

function ImageField({ name, label, existing, required, help, tall }: {
  name: "pc" | "mobile"; label: string; existing: string | null; required?: boolean; help: string; tall?: boolean;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const objectUrl = useRef<string | null>(null);
  useEffect(() => () => { if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); }, []);
  function select(event: ChangeEvent<HTMLInputElement>) {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    const file = event.target.files?.[0];
    objectUrl.current = file ? URL.createObjectURL(file) : null;
    setPreview(objectUrl.current);
  }
  const source = preview || existing;

  return <div className={styles.imageField}>
    <span className={styles.fieldLabel} id={`popup-${name}-label`}>{label}</span>
    <label className={styles.dropzone} data-tall={tall || undefined} data-filled={source ? "" : undefined}>
      {source ? <Thumbnail src={source} alt="" className={styles.dropPreview} /> : null}
      <span className={adminButtonClass("secondary", "sm")}>이미지 올리기</span>
      <small>{help}</small>
      <input name={name} type="file" accept={imageTypes} required={required} onChange={select} aria-labelledby={`popup-${name}-label`} />
    </label>
  </div>;
}

function PopupForm({ row, limit, promotionChoices, onDismiss, onSaved }: {
  row: PopupRow | null; limit: boolean; promotionChoices: PromotionChoice[]; onDismiss: () => void; onSaved: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState(row?.title ?? "");
  const [alt, setAlt] = useState(row?.alt_text ?? "");
  const [link, setLink] = useState(row?.link_url ?? "");
  const [start, setStart] = useState(popupDateInput(row?.starts_at ?? null));
  const [end, setEnd] = useState(popupDateInput(row?.ends_at ?? null, true));
  const external = popupLink(link.trim())?.external;
  const alert = /가격|할인|이벤트|[%％]/.test(`${title} ${alt}`);
  const pc = row?.image_pc ? popupImageSource(row.image_pc) : null;
  const mobile = row?.image_mobile ? popupImageSource(row.image_mobile) : null;
  const atLimit = !row?.enabled && limit;
  const [mobileOpen, setMobileOpen] = useState(Boolean(mobile));

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => { if (modal?.open) modal.close(); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      form.set("id", row?.id ?? "");
      form.set("version", row?.updated_at ?? "");
      for (const field of ["pc", "mobile"]) {
        const file = form.get(field);
        if (file instanceof File && file.size) form.set(field, await prepareFile(file));
      }
      const result = await savePopup(form);
      if (result.ok) {
        onSaved(result.message);
        return;
      }
      setError(result.message);
    } catch {
      setError("이미지 크기나 파일 형식을 확인한 뒤 다시 시도해 주세요.");
    } finally {
      setPending(false);
    }
  }

  return <dialog ref={dialog} className={styles.formDialog} aria-labelledby="popup-form-title" aria-modal="true"
    onClose={(event) => { if (!event.currentTarget.open) onDismiss(); }}
    onCancel={(event) => { if (pending) event.preventDefault(); }}>
    <header><h2 id="popup-form-title">{row ? "팝업 수정" : "팝업 추가"}</h2>
      <button type="button" className={styles.close} aria-label="닫기" disabled={pending} onClick={() => dialog.current?.close()}>✕</button>
    </header>
    <form className={styles.form} onSubmit={submit}>
      <div className={styles.formGrid}>
        <div className={styles.imageColumn}>
          <ImageField name="pc" label="PC 이미지" existing={pc} required={!pc} help="가로 600px 이상 권장" tall />
          {mobileOpen ? <>
            <ImageField name="mobile" label="모바일 이미지 (선택)" existing={mobile} help="비우면 PC 이미지를 사용합니다." />
            {mobile ? <label className={styles.check}><input name="removeMobile" type="checkbox" /> 기존 모바일 이미지 제거</label> : null}
          </> : <div className={styles.addMobile}>
            <button type="button" onClick={() => setMobileOpen(true)}>+ 모바일 이미지 따로 넣기</button>
            <small>비우면 PC 이미지를 사용합니다.</small>
          </div>}
        </div>
        <div className={styles.fieldColumn}>
          <AdminLabel>이름 (관리용)<AdminInput name="title" required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} /></AdminLabel>
          <AdminLabel>이미지 대체텍스트<AdminInput name="alt" required maxLength={500} value={alt} onChange={(event) => setAlt(event.target.value)} /></AdminLabel>
          <div className={styles.dates}>
            <AdminLabel>클릭 링크 (선택)<AdminInput name="link" placeholder="/column/… 또는 https://…" maxLength={1800}
              value={link} onChange={(event) => setLink(event.target.value)} /></AdminLabel>
            <AdminLabel>프로모션에서 선택<AdminSelect
              value={promotionChoices.some(({ slug }) => link === `/promotion/${slug}`) ? link : ""}
              onChange={(event) => { if (event.target.value) setLink(event.target.value); }}>
              <option value="">프로모션 선택</option>
              {promotionChoices.map(({ slug, title, active }) => <option key={slug} value={`/promotion/${slug}`}>{title}{active ? "" : " (현재 미노출)"}</option>)}
            </AdminSelect></AdminLabel>
            {external ? <label className={`${styles.check} ${styles.fullRow}`}><input name="newTab" type="checkbox" defaultChecked={row?.open_in_new_tab} /> 새 창에서 열기</label> : null}
            <AdminLabel>시작일<AdminInput name="starts" type="date" value={start} max={end || undefined} onChange={(event) => setStart(event.target.value)} /></AdminLabel>
            <AdminLabel>종료일<AdminInput name="ends" type="date" value={end} min={start || undefined} onChange={(event) => setEnd(event.target.value)} /></AdminLabel>
          </div>
          <small>서울 시간 기준입니다. 종료일을 포함하며, 날짜를 비우면 해당 기간 제한이 없습니다.</small>
        </div>
      </div>
      <p className={alert ? styles.dangerNotice : styles.notice} aria-live="polite">{POPUP_AD_NOTICE}</p>
      {atLimit ? <small className={styles.limit}>켜진 팝업은 최대 5개입니다. 지금은 꺼진 상태로 저장할 수 있습니다.</small> : null}
      <div className={styles.saveRow}>
        <label className={styles.enabledSwitch}>
          <span className={styles.switchTrack}><input type="checkbox" role="switch" name="enabled" defaultChecked={row?.enabled} disabled={atLimit} /></span>
          팝업 켜기
        </label>
        <span className={styles.spacer} aria-hidden="true" />
        <AdminButton disabled={pending} onClick={() => dialog.current?.close()}>취소</AdminButton>
        <AdminButton variant="primary" type="submit" disabled={pending}>{pending ? "저장 중…" : "저장하기"}</AdminButton>
      </div>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
    </form>
  </dialog>;
}

export function PopupManager({ rows, now, promotionChoices }: { rows: PopupRow[]; now: number; promotionChoices: PromotionChoice[] }) {
  const [editor, setEditor] = useState<PopupRow | null | undefined>();
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string>();
  const [confirm, confirmDialog] = useConfirm();
  const enabled = rows.filter((row) => row.enabled).length;
  const atLimit = enabled >= MAX_HOME_POPUPS;

  async function run(row: PopupRow, command: Command) {
    if (isPending) return;
    if (command === "toggle" && !row.enabled && atLimit) {
      setFeedback({ ok: false, message: "켜진 팝업은 최대 5개입니다. 다른 팝업을 끈 뒤 다시 시도해 주세요." });
      return;
    }
    if (command === "delete" && !await confirm({ title: "이 팝업을 삭제할까요?", body: `“${row.title}” 팝업이 목록과 홈 화면에서 사라집니다.`, confirmLabel: "삭제" })) return;
    setBusyId(row.id);
    startTransition(async () => {
      try {
        const response = await changePopup(row.id, row.updated_at, command, !row.enabled);
        setFeedback(response);
      } catch {
        setFeedback({ ok: false, message: "변경하지 못했습니다. 잠시 후 다시 시도해 주세요." });
      } finally {
        setBusyId(undefined);
      }
    });
  }

  return <>
    <PageHeader title="메인 팝업" className={styles.pageHeader} actions={<AdminButton variant="primary" disabled={isPending} onClick={() => setEditor(null)}>+ 팝업 추가</AdminButton>}>
      <p>홈에서 PC는 앞의 최대 {MAX_DESKTOP_POPUPS}개를 개별 창으로 표시하고, 모바일은 순서대로 한 장씩 넘겨봅니다.</p>
    </PageHeader>
    <div className={styles.workspace}>
      <section className={styles.listPane} aria-labelledby="popup-list">
        <div className={styles.listHeader}><SectionTitle id="popup-list">팝업 목록</SectionTitle><span>켜짐 {enabled} / {MAX_HOME_POPUPS}</span></div>
        <div role="status" className={feedback?.ok ? styles.success : styles.error}>{feedback?.message}</div>
        {rows.length ? <ul className={styles.list}>
          {rows.map((row, index) => {
            const state = popupStatus(row, now);
            const link = row.link_url ? popupLink(row.link_url) : null;
            return <li key={row.id} className={styles.card} aria-busy={isPending && busyId === row.id}>
              <div className={styles.order} aria-label={`${index + 1}번째 팝업`}>
                <AdminButton variant="ghost" size="sm" disabled={isPending || index === 0} aria-label={`${row.title} 위로`} onClick={() => run(row, "up")}>▲</AdminButton>
                <AdminButton variant="ghost" size="sm" disabled={isPending || index === rows.length - 1} aria-label={`${row.title} 아래로`} onClick={() => run(row, "down")}>▼</AdminButton>
              </div>
              <Thumbnail className={styles.thumbnail} src={row.image_pc ? popupImageSource(row.image_pc) : null} alt="" />
              <div className={styles.cardText}>
                <div className={styles.cardTitle}><h3>{row.title}</h3><StatusBadge status={state}>{statusLabels[state]}</StatusBadge></div>
                <p>{displayPeriod(row)}</p>
                <p>{row.image_mobile ? "PC·모바일 이미지 각각" : "모바일은 PC 이미지 사용"} · {link ? `클릭 시 ${link.href}${link.external && row.open_in_new_tab ? " (새 창)" : ""}` : "링크 없음"}</p>
              </div>
              <div className={styles.cardActions}>
                <button type="button" role="switch" aria-label={`${row.title} 표시`} aria-checked={row.enabled}
                  className={styles.switch} disabled={isPending} onClick={() => run(row, "toggle")}><i aria-hidden="true" />{row.enabled ? "켜짐" : "꺼짐"}</button>
                <div>
                  <AdminButton variant="ghost" size="sm" aria-label={`${row.title} 수정`} disabled={isPending} onClick={() => setEditor(row)}>수정</AdminButton>
                  <AdminButton variant="ghost" size="sm" className={styles.deleteButton} aria-label={`${row.title} 삭제`} onClick={() => run(row, "delete")} disabled={isPending}>삭제</AdminButton>
                </div>
              </div>
            </li>;
          })}
        </ul> : <div className={styles.empty}>
          <p>등록된 팝업이 없습니다</p>
          <AdminButton disabled={isPending} onClick={() => setEditor(null)}>첫 팝업 만들기</AdminButton>
        </div>}
        <p className={styles.notice}>{POPUP_AD_NOTICE}</p>
      </section>
      <PopupLayoutEditor rows={rows} now={now} activePromotionSlugs={promotionChoices.filter(({ active }) => active).map(({ slug }) => slug)} />
    </div>
    {editor !== undefined ? <PopupForm key={editor?.id ?? "new"} row={editor} limit={atLimit} promotionChoices={promotionChoices}
      onDismiss={() => setEditor(undefined)} onSaved={(message) => {
        setEditor(undefined);
        setFeedback({ ok: true, message });
      }} /> : null}
    {confirmDialog}
  </>;
}
