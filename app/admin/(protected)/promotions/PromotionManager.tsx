"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { AdminButton, AdminCard, AdminInput, AdminLabel, AdminLink, AdminSelect, AdminTextarea, PageHeader, StatusBadge } from "@/app/admin/ui";
import { changePromotion, checkPromotionSlug, savePromotion } from "@/app/admin/promotionActions";
import { PromotionArtwork, PromotionCard } from "@/components/PromotionCard";
import { popupDateBoundary, popupDateInput, popupSeoulDay } from "@/lib/popups";
import { blankPromotion, promotionBackgrounds, promotionPeriod, promotionRanges, promotionStatus, promotionStatusLabels, suggestPromotionSlug, type Promotion, type PromotionItem } from "@/lib/promotions";
import styles from "./promotions.module.css";

type Option = { value: string; label: string };
type Options = { treatmentOptions: Option[]; columnOptions: Option[] | null };
type Message = { ok: boolean; message: string };
type ItemRow = PromotionItem & { id: number };
const emptyItem: PromotionItem = { name: "", sub: "", regular_price: "", event_price: "" };
const accept = "image/jpeg,image/png,image/webp,image/avif";

function previewDate(value: string, end = false) {
  try { return popupDateBoundary(value, end); }
  catch { return null; }
}

function useImagePreview(existing: string) {
  const [preview, setPreview] = useState(existing);
  const objectUrl = useRef("");
  useEffect(() => () => { if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); }, []);
  function select(file?: File) {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = file ? URL.createObjectURL(file) : "";
    setPreview(objectUrl.current || existing);
  }
  return { preview, select };
}

function LinkedPageSelect({ name, label, defaultValue, options }: { name: string; label: string; defaultValue: string; options: Option[] | null }) {
  const storedOptionMissing = defaultValue && !options?.some((option) => option.value === defaultValue);
  return <AdminLabel hint={options === null ? "칼럼 목록을 불러오지 못했습니다" : undefined}>{label}<AdminSelect name={name} defaultValue={defaultValue} disabled={options === null}>
    <option value="">선택 안 함</option>
    {storedOptionMissing ? <option value={defaultValue}>{defaultValue}{options === null ? "" : " (현재 미공개)"}</option> : null}
    {options?.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
  </AdminSelect></AdminLabel>;
}

function PromotionEditor({ row, treatmentOptions, columnOptions, onClose, onSaved }: Options & {
  row: Promotion | null; onClose: () => void; onSaved: (message: Message) => void;
}) {
  const initial = row ?? blankPromotion;
  const [copy, setCopy] = useState({ title: initial.title, summary: initial.summary, category: initial.category });
  const [slug, setSlug] = useState(initial.slug);
  const [manualSlug, setManualSlug] = useState(Boolean(row));
  const [slugResult, setSlugResult] = useState<{ slug: string; message: Message }>();
  const [checking, checkTransition] = useTransition();
  const [equipment, setEquipment] = useState({
    thumb_mode: initial.thumb_mode, thumb_bg: initial.thumb_bg, thumb_size: initial.thumb_size, thumb_x: initial.thumb_x, thumb_y: initial.thumb_y,
  });
  const [thumbOverlay, setThumbOverlay] = useState(initial.thumb_overlay !== false);
  const [dates, setDates] = useState({ start: popupDateInput(initial.starts_at), end: popupDateInput(initial.ends_at, true) });
  const [items, setItems] = useState<ItemRow[]>(() => initial.items.map((item, id) => ({ ...item, id })));
  const nextItem = useRef(items.length);
  const thumb = useImagePreview(initial.thumb_image);
  const detail = useImagePreview(initial.detail_image ?? "");
  const [removeDetail, setRemoveDetail] = useState(false);
  const [isSaving, saveTransition] = useTransition();
  const [feedback, setFeedback] = useState<Message>();
  const modal = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = modal.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  function checkSlug() {
    checkTransition(async () => {
      try {
        setSlugResult({ slug, message: await checkPromotionSlug(slug, row?.id ?? "") });
      } catch {
        setSlugResult({ slug, message: { ok: false, message: "주소를 확인하지 못했습니다." } });
      }
    });
  }

  function moveItem(index: number, offset: number) {
    setItems((current) => {
      const next = current.slice();
      [next[index], next[index + offset]] = [next[index + offset], next[index]];
      return next;
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    const values = new FormData(event.currentTarget);
    values.set("id", row?.id ?? "");
    values.set("version", row?.updated_at ?? "");
    setFeedback(undefined);
    saveTransition(async () => {
      try {
        const result = await savePromotion(values);
        if (result.ok) onSaved(result);
        else setFeedback(result);
      } catch {
        setFeedback({ ok: false, message: "프로모션을 저장하지 못했습니다." });
      }
    });
  }

  const preview = { ...initial, ...copy, ...equipment, slug, thumb_image: thumb.preview, thumb_overlay: thumbOverlay,
    starts_at: previewDate(dates.start), ends_at: previewDate(dates.end, true) };

  return <dialog ref={modal} className={styles.dialog} aria-labelledby="promotion-form-title"
    onCancel={(event) => { if (isSaving) event.preventDefault(); }}
    onClose={() => { if (!modal.current?.open) onClose(); }}>
    <header className={styles.dialogHeader}>
      <h2 id="promotion-form-title">{row ? "프로모션 수정" : "프로모션 추가"}</h2>
      <div>
        {row ? <AdminLink href={`/promotion/${row.slug}?preview`} target="_blank" rel="noopener noreferrer">저장된 내용 미리보기 ↗</AdminLink> : null}
        <AdminButton disabled={isSaving} onClick={() => modal.current?.close()}>닫기</AdminButton>
      </div>
    </header>
    <form onSubmit={submit} className={styles.editor}>
      <div className={styles.fields}>
        <AdminLabel>제목<AdminInput name="title" required maxLength={150} value={copy.title} onChange={(event) => {
          const title = event.target.value;
          setCopy({ ...copy, title });
          if (!manualSlug) setSlug(suggestPromotionSlug(title, `event-${popupSeoulDay().replaceAll("-", "")}`));
        }} /></AdminLabel>
        <div>
          <div className={styles.slug}>
            <AdminLabel hint="/promotion/ 뒤에 붙는 주소입니다.">이벤트 주소<AdminInput name="slug" value={slug} maxLength={120}
              pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required onChange={(event) => { setManualSlug(true); setSlug(event.target.value); }} /></AdminLabel>
            <AdminButton disabled={checking || !slug} onClick={checkSlug}>중복 확인</AdminButton>
          </div>
          {slugResult?.slug === slug ? <p role="status" className={slugResult.message.ok ? styles.success : styles.error}>{slugResult.message.message}</p> : null}
        </div>
        <div className={styles.twoFields}>
          <AdminLabel>카테고리<AdminInput name="category" maxLength={60} value={copy.category} onChange={(event) => setCopy({ ...copy, category: event.target.value })} /></AdminLabel>
          <AdminLabel>한 줄 소개<AdminInput name="summary" maxLength={250} value={copy.summary} onChange={(event) => setCopy({ ...copy, summary: event.target.value })} /></AdminLabel>
        </div>
        <div className={styles.twoFields}>
          <AdminLabel hint="JPG, PNG, WebP, AVIF · 1.7MB 이하">썸네일 업로드<AdminInput name="thumb" type="file" accept={accept}
            onChange={(event) => thumb.select(event.target.files?.[0])} /></AdminLabel>
          <AdminLabel>썸네일 모드<AdminSelect name="thumb_mode" value={equipment.thumb_mode}
            onChange={(event) => setEquipment({ ...equipment, thumb_mode: event.target.value as Promotion["thumb_mode"] })}>
            <option value="photo">사진</option><option value="equipment">장비</option>
          </AdminSelect></AdminLabel>
        </div>
        <input type="hidden" name="thumb_bg" value={equipment.thumb_bg} />
        <input type="hidden" name="thumb_overlay" value={String(thumbOverlay)} />
        {equipment.thumb_mode === "photo" ? <label className={styles.check}>
          <input type="checkbox" checked={thumbOverlay} onChange={(event) => setThumbOverlay(event.target.checked)} /> 사진 위에 제목 표시
        </label> : null}
        {equipment.thumb_mode === "equipment" ? <>
          <fieldset className={styles.presets}><legend>배경 프리셋</legend>
            {Object.entries(promotionBackgrounds).map(([key, preset]) => <button type="button" key={key} aria-pressed={equipment.thumb_bg === key}
              onClick={() => setEquipment({ ...equipment, thumb_bg: key as Promotion["thumb_bg"] })}>
              <span aria-hidden="true" style={{ backgroundImage: `url(${preset.src})` }} />{preset.label}
            </button>)}
          </fieldset>
          <div className={styles.sliders}>
            {(Object.keys(promotionRanges) as (keyof typeof promotionRanges)[]).map((key) => <label key={key}>
              <span>{promotionRanges[key].label}<output htmlFor={key}>{equipment[key]}</output></span>
              <input id={key} type="range" name={key} min={promotionRanges[key].min} max={promotionRanges[key].max}
                value={equipment[key]} onChange={(event) => setEquipment({ ...equipment, [key]: Number(event.target.value) })} />
            </label>)}
          </div>
        </> : Object.keys(promotionRanges).map((key) => <input key={key} type="hidden" name={key} value={equipment[key as keyof typeof promotionRanges]} />)}

        <div className={styles.twoFields}>
          <AdminLabel>시작일<AdminInput name="starts_at" type="date" max={dates.end || undefined} value={dates.start} onChange={(event) => setDates({ ...dates, start: event.target.value })} /></AdminLabel>
          <AdminLabel>종료일<AdminInput name="ends_at" type="date" min={dates.start || undefined} value={dates.end} onChange={(event) => setDates({ ...dates, end: event.target.value })} /></AdminLabel>
        </div>
        <AdminLabel>대상<AdminInput name="target" maxLength={220} defaultValue={initial.target} /></AdminLabel>
        <AdminLabel hint="비우면 사이트 설정의 네이버 예약 주소를 사용합니다.">예약 주소<AdminInput name="booking_url" maxLength={1800} defaultValue={initial.booking_url ?? ""} /></AdminLabel>

        <fieldset className={styles.items}><legend>가격표</legend>
          {items.map((item, index) => <div className={styles.item} key={item.id}>
            <div className={styles.twoFields}>
              <AdminLabel>시술 구성<AdminInput name="item_name" defaultValue={item.name} maxLength={150} /></AdminLabel>
              <AdminLabel>부위·샷 수<AdminInput name="item_sub" defaultValue={item.sub} maxLength={200} /></AdminLabel>
              <AdminLabel>정상가<AdminInput name="item_regular_price" defaultValue={item.regular_price} maxLength={80} /></AdminLabel>
              <AdminLabel>이벤트가<AdminInput name="item_event_price" defaultValue={item.event_price} maxLength={80} /></AdminLabel>
            </div>
            <div className={styles.itemActions}>
              <AdminButton disabled={index === 0} onClick={() => moveItem(index, -1)} aria-label={`${index + 1}번 가격표 행 위로`}>▲</AdminButton>
              <AdminButton disabled={index === items.length - 1} onClick={() => moveItem(index, 1)} aria-label={`${index + 1}번 가격표 행 아래로`}>▼</AdminButton>
              <AdminButton variant="ghost" onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}>행 삭제</AdminButton>
            </div>
          </div>)}
          <AdminButton disabled={items.length >= 60} onClick={() => {
            const id = nextItem.current++;
            setItems((current) => [...current, { ...emptyItem, id }]);
          }}>+ 행 추가</AdminButton>
        </fieldset>

        <div className={styles.twoFields}>
          <AdminLabel>상세 이미지 업로드<AdminInput name="detail" type="file" accept={accept} onChange={(event) => {
            detail.select(event.target.files?.[0]); setRemoveDetail(false);
          }} /></AdminLabel>
          <AdminLabel>상세 이미지 대체텍스트<AdminInput name="detail_image_alt" defaultValue={initial.detail_image_alt} maxLength={300} /></AdminLabel>
        </div>
        {initial.detail_image ? <label className={styles.check}><input type="checkbox" name="removeDetail" checked={removeDetail}
          onChange={(event) => setRemoveDetail(event.target.checked)} /> 기존 상세 이미지 제거</label> : null}
        <AdminLabel>추가 안내문<AdminTextarea name="notice" defaultValue={initial.notice} maxLength={3000} /></AdminLabel>
        <div className={styles.twoFields}>
          <LinkedPageSelect name="related_treatment" label="관련 시술" options={treatmentOptions} defaultValue={initial.related_treatment ?? ""} />
          <LinkedPageSelect name="related_column_slug" label="관련 원장 칼럼" options={columnOptions} defaultValue={initial.related_column_slug ?? ""} />
        </div>
        <label className={styles.check}><input type="checkbox" name="enabled" defaultChecked={initial.enabled} /> 프로모션 켜기</label>
        {feedback ? <p role="alert" className={styles.error}>{feedback.message}</p> : null}
        <AdminButton variant="primary" type="submit" disabled={isSaving}>{isSaving ? "저장 중…" : "저장하기"}</AdminButton>
      </div>
      <aside className={styles.livePreview} aria-label="카드 미리보기">
        <h3>공개 카드 미리보기</h3>
        <PromotionCard promotion={preview} linked={false} />
        {detail.preview && !removeDetail ? <div className={styles.posterPreview}>
          <h3>상세 이미지</h3>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={detail.preview} alt="" />
        </div> : null}
      </aside>
    </form>
  </dialog>;
}

export function PromotionManager({ promotions, now, treatmentOptions, columnOptions, pageCard }: Options & { promotions: Promotion[]; now: number; pageCard: ReactNode }) {
  const [editor, setEditor] = useState<Promotion | null | undefined>();
  const [feedback, setFeedback] = useState<Message>();
  const [pending, startTransition] = useTransition();

  function change(row: Promotion, operation: Parameters<typeof changePromotion>[2]) {
    startTransition(async () => {
      try { setFeedback(await changePromotion(row.id, row.updated_at, operation, !row.enabled)); }
      catch { setFeedback({ ok: false, message: "변경하지 못했습니다. 다시 시도해 주세요." }); }
    });
  }

  return <>
    <PageHeader title="프로모션" actions={<AdminButton variant="primary" onClick={() => setEditor(null)}>+ 프로모션 추가</AdminButton>}>
      <p>이벤트의 노출 기간, 표시 순서와 예약 링크를 관리합니다.</p>
    </PageHeader>
    {pageCard}
    {columnOptions === null ? <p role="status" className={styles.error}>칼럼 목록을 불러오지 못했습니다</p> : null}
    {feedback ? <p role="status" className={feedback.ok ? styles.success : styles.error}>{feedback.message}</p> : null}
    {promotions.length ? <ul className={styles.list}>{promotions.map((row, index) => {
      const status = promotionStatus(row, now);
      return <li key={row.id}><AdminCard className={styles.card}>
        <div className={styles.order}>
          <AdminButton disabled={pending || index === 0} onClick={() => change(row, "up")} aria-label={`${row.title} 위로`}>▲</AdminButton>
          <AdminButton disabled={pending || index === promotions.length - 1} onClick={() => change(row, "down")} aria-label={`${row.title} 아래로`}>▼</AdminButton>
        </div>
        <PromotionArtwork promotion={row} className={styles.thumbnail} />
        <div className={styles.cardCopy}>
          <div><h2>{row.title}</h2> <StatusBadge status={status}>{promotionStatusLabels[status]}</StatusBadge></div>
          <p>{promotionPeriod(row).label || "상시"}</p>
        </div>
        <div className={styles.actions}>
          <button type="button" role="switch" aria-checked={row.enabled} className={styles.switch}
            aria-label={`${row.title} 표시`} disabled={pending} onClick={() => change(row, "toggle")}><i aria-hidden="true" />{row.enabled ? "켜짐" : "꺼짐"}</button>
          <AdminLink variant="ghost" href={`/promotion/${row.slug}?preview`} target="_blank" rel="noopener noreferrer">미리보기</AdminLink>
          <AdminButton variant="ghost" onClick={() => setEditor(row)}>수정</AdminButton>
        </div>
      </AdminCard></li>;
    })}</ul> : <AdminCard>등록된 프로모션이 없습니다.</AdminCard>}
    {editor !== undefined ? <PromotionEditor row={editor} key={editor?.id ?? "new"} treatmentOptions={treatmentOptions}
      columnOptions={columnOptions} onClose={() => setEditor(undefined)} onSaved={(message) => { setEditor(undefined); setFeedback(message); }} /> : null}
  </>;
}
