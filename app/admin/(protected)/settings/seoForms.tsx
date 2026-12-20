"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";
import { addRedirect, removeRedirect, saveColumnSeo } from "@/app/admin/seoActions";
import { uploadColumnImage } from "@/app/admin/columnActions";
import { AdminButton, AdminCard, AdminInput, AdminLabel, AdminTextarea, StatusBadge } from "@/app/admin/ui";
import { isNumericColumnSlug } from "@/lib/adminColumnNumber";
import { SettingsActions, ShareImagePreview } from "./SettingsFields";
import settingsStyles from "./settings.module.css";
import styles from "./seo.module.css";

type Result = { ok: boolean; message: string } | null;
type Option = { id: string; title: string; status: "draft" | "published" | "archived" };

function Feedback({ result }: { result: Result }) {
  return <p role="status" className={result ? (result.ok ? styles.success : styles.failed) : undefined}>{result?.message}</p>;
}

export function ColumnChooser({ active, columns }: { active: Option; columns: Option[] }) {
  const [query, setQuery] = useState("");
  const dropdown = useRef<HTMLDetailsElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const result = columns.filter(({ title }) => title.toLowerCase().includes(query.trim().toLowerCase()));
  return <details ref={dropdown} className={styles.chooser} onToggle={(event) => {
    if (event.currentTarget.open) search.current?.focus();
  }} onKeyDown={(event) => {
    if (event.key === "Escape" && dropdown.current) {
      dropdown.current.open = false;
      dropdown.current.querySelector("summary")?.focus();
    }
  }}>
    <summary>{active.title}</summary>
    <div className={styles.options}>
      <AdminInput ref={search} type="search" aria-label="칼럼 제목 검색" placeholder="칼럼 제목 검색" value={query} onChange={(event) => setQuery(event.target.value)} />
      {result.length ? <ul aria-label="칼럼 검색 결과">{result.map((column) => <li key={column.id}>
        <Link href={`/admin/settings?tab=column&id=${column.id}`} aria-current={column.id === active.id ? "page" : undefined} onClick={() => {
          if (dropdown.current) dropdown.current.open = false;
          setQuery("");
        }}>{column.title}<StatusBadge status={column.status === "published" ? "published" : "draft"}>{column.status === "published" ? "발행" : "임시저장"}</StatusBadge></Link>
      </li>)}</ul> : <p>검색 결과가 없습니다.</p>}
    </div>
  </details>;
}

type ColumnSeoFormProps = {
  chooser: ReactNode;
  id: string;
  version: string;
  everPublished: boolean;
  slug: string;
  automatic: { title: string; description: string };
  seo: { title?: string; description?: string; image?: string; alt?: string; keywords: string[] };
  defaultImage: string;
  details: { label: string; value: string }[];
  siteUrl: string;
};

function LengthHint({ value, min, max }: { value: string; min: number; max: number }) {
  const count = Array.from(value).length;
  const warning = count < min || count > max;
  return <small className={warning ? styles.warning : styles.muted}>{count}자 · 권장 {min}~{max}자</small>;
}

export function ColumnSeoForm({ chooser, id, version, everPublished, slug, automatic, seo, defaultImage, details, siteUrl }: ColumnSeoFormProps) {
  const [result, action, pending] = useActionState(saveColumnSeo.bind(null, id), null);
  const [title, setTitle] = useState(seo.title ?? "");
  const [address, setAddress] = useState(slug);
  const [image, setImage] = useState(seo.image ?? "");
  const [alt, setAlt] = useState(seo.alt ?? "");
  const [keywords, setKeywords] = useState(seo.keywords);
  const [keyword, setKeyword] = useState("");
  const [uploading, setUploading] = useState(false);
  const [imageMessage, setImageMessage] = useState<string>();
  const [showFeedback, setShowFeedback] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const previewTitle = title.trim() || automatic.title;
  const previewDescription = automatic.description;
  const previewImage = image.trim() || defaultImage;
  const previewSrc = /^(?:\/(?!\/)|https:\/\/[^/\s])/.test(previewImage) ? previewImage : undefined;
  const origin = new URL(siteUrl).host;
  const addressLocked = everPublished || isNumericColumnSlug(slug);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const field = params.get("focus");
    if (field !== "title" && field !== "description") return;
    const input = document.getElementById(`column-seo-${field}`);
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return;
    input.scrollIntoView({ block: "center" });
    input.focus({ preventScroll: true });
    const term = params.get("term");
    const index = term ? input.value.indexOf(term) : -1;
    if (term && index >= 0) input.setSelectionRange(index, index + term.length);
  }, [id]);

  function cancelChanges() {
    setTitle(seo.title ?? "");
    setAddress(slug);
    setImage(seo.image ?? "");
    setAlt(seo.alt ?? "");
    setKeywords(seo.keywords);
    setKeyword("");
    setImageMessage(undefined);
    setShowFeedback(false);
  }

  function handleKeyword(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    const entry = keyword.trim();
    if (!entry || keywords.length >= 30) return;
    if (!keywords.includes(entry)) setKeywords([...keywords, entry]);
    setKeyword("");
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const field = event.currentTarget;
    const file = field.files?.[0];
    if (!file) return;
    field.value = "";
    setUploading(true);
    setImageMessage(undefined);
    try {
      const payload = new FormData();
      payload.set("image", file);
      const result = await uploadColumnImage(id, payload);
      if (result.src) setImage(result.src);
      setImageMessage(result.message || "이미지를 올렸습니다. 저장하면 반영됩니다.");
    } catch {
      setImageMessage("이미지를 올리지 못했습니다.");
    } finally {
      setUploading(false);
    }
  }

  return <form className={settingsStyles.form} action={action} onSubmit={() => setShowFeedback(true)}>
    <input type="hidden" name="version" value={version} />
    <div className={styles.editor}>
      <AdminCard className={styles.seoPanel}>
        <div className={styles.chooserGroup}><span>칼럼 선택</span>{chooser}</div>
        <AdminLabel><span className={styles.fieldTitle}>검색 제목<LengthHint value={previewTitle} min={30} max={60} /></span>
          <AdminInput id="column-seo-title" name="title" maxLength={180} value={title} placeholder={automatic.title} onChange={(event) => setTitle(event.target.value)} />
        </AdminLabel>
        <AdminLabel><span className={styles.fieldTitle}>검색 설명 · 자동<small>{Array.from(previewDescription).length}/120자</small></span>
          <AdminTextarea id="column-seo-description" rows={3} value={previewDescription} readOnly />
          <small>편집 화면에서 확정한 첫 핵심 문장 또는 본문 요약으로 만들어집니다.</small>
        </AdminLabel>
        <div className={styles.keywordField}>
          <AdminLabel>키워드<AdminInput value={keyword} maxLength={60} placeholder="입력한 뒤 Enter" onKeyDown={handleKeyword} onChange={(event) => setKeyword(event.target.value)} /></AdminLabel>
          {keywords.length ? <ul className={styles.chips}>{keywords.map((entry) => <li key={entry}>
            <input type="hidden" name="keywords" value={entry} />
            <button type="button" aria-label={`${entry} 키워드 삭제`} onClick={() => setKeywords(keywords.filter((item) => item !== entry))}>{entry} <span aria-hidden="true">×</span></button>
          </li>)}</ul> : null}
        </div>
        <AdminLabel>주소
          <span className={styles.prefixField}><span>{origin}/column/</span><AdminInput name="slug" required readOnly={addressLocked} maxLength={80} value={address} onChange={(event) => setAddress(event.target.value)} /></span>
          {addressLocked ? <small className={styles.muted}>이 칼럼의 주소는 변경할 수 없습니다.</small> : null}
        </AdminLabel>
      </AdminCard>
      <aside className={styles.preview}>
        <section aria-label="검색 결과 미리보기">
          <h2 className={styles.previewTitle}>검색 결과 미리보기</h2>
          <AdminCard className={styles.serp}>
            <div>{origin} › column › {address.trim() || slug}</div>
            <strong>{previewTitle}</strong>
            <p>{previewDescription || "검색 설명이 여기에 표시됩니다."}</p>
          </AdminCard>
        </section>
        <AdminCard className={styles.imageFields}>
          <div className={styles.imagePicker}>
            <ShareImagePreview src={previewSrc} alt={alt.trim() || "칼럼 공유 대표 이미지"}>
              <small>검색 결과와 링크 공유에 쓰이는 이미지입니다.</small>
            </ShareImagePreview>
            <AdminInput ref={fileInput} type="file" hidden
              accept="image/jpeg,image/png,image/webp,image/avif" onChange={upload} disabled={uploading || pending} />
            <AdminButton type="button" disabled={uploading || pending} onClick={() => fileInput.current?.click()}>
              {uploading ? "올리는 중…" : "변경"}
            </AdminButton>
          </div>
          <AdminLabel>대표 이미지 주소<AdminInput name="image" maxLength={1500} value={image} placeholder={defaultImage} onChange={(event) => setImage(event.target.value)} /></AdminLabel>
          {imageMessage ? <p role="status">{imageMessage}</p> : null}
          <AdminLabel>이미지 대체텍스트<AdminInput name="alt" maxLength={500} value={alt} placeholder="비우면 칼럼 제목을 사용합니다" onChange={(event) => setAlt(event.target.value)} /></AdminLabel>
        </AdminCard>
        <AdminCard className={styles.panel} heading={<>AI 검색용 정보 <small>(자동)</small></>}>
          <p>FAQ · 작성자 · 감수일 · 관련 시술이 구조화 데이터로 들어갑니다.</p>
          <dl className={styles.details}>{details.map(({ label, value }) => <div key={label}>
            <dt>{label}</dt><dd className={value ? "" : styles.warning}>{value || "누락"}</dd>
          </div>)}</dl>
        </AdminCard>
      </aside>
    </div>
    <SettingsActions result={showFeedback ? result : null} pending={pending} uploading={uploading} onCancel={cancelChanges} />
  </form>;
}

function RedirectRow({ from_path, to_path }: { from_path: string; to_path: string }) {
  const [result, action, pending] = useActionState(removeRedirect.bind(null, from_path), null);
  return <li><span>{from_path}</span><span>{to_path}</span><form action={action}>
    <AdminButton type="submit" aria-label={`${from_path} 연결 삭제`} disabled={pending}>삭제</AdminButton>
    <Feedback result={result} />
  </form></li>;
}

export function RedirectManager({ redirects, unavailable }: { redirects: { from_path: string; to_path: string }[]; unavailable: boolean }) {
  const [result, action, pending] = useActionState(addRedirect, null);
  return <AdminCard className={styles.panel} heading="이전 주소 연결">
    <p>이전 사이트의 전체 URL 또는 경로를 입력하세요. 새 주소로 영구 이동합니다.</p>
    {unavailable ? <p role="alert">연결 목록을 불러오지 못했습니다.</p> : <>
      <form action={action} className={styles.redirectForm}>
        <AdminLabel>이전 주소<AdminInput name="source" placeholder="/old-column" required /></AdminLabel>
        <AdminLabel>새 주소<AdminInput name="destination" placeholder="/column/새-칼럼" required /></AdminLabel>
        <AdminButton type="submit" disabled={pending}>{pending ? "등록 중…" : "추가"}</AdminButton>
      </form>
      <Feedback result={result} />
      {redirects.length ? <ul className={styles.redirectList} aria-label="등록된 이전 주소">
        {redirects.map((redirect) => <RedirectRow key={redirect.from_path} {...redirect} />)}
      </ul> : <p className={styles.muted}>등록된 이전 주소가 없습니다.</p>}
    </>}
  </AdminCard>;
}
