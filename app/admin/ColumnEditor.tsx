"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { ColumnArticle, type ColumnArticleEditor, type ColumnEditorFieldKind } from "@/app/column/[slug]/ColumnArticle";
import { InlineRichText } from "@/components/motion/HighlightedText";
import { getConcernItems, type SiteContent } from "@/content/site-content-types";
import { categories } from "@/content/treatments";
import type { Column, ColumnImageSection } from "@/content/types";
import type { ColumnRow } from "@/lib/adminColumnStore";
import type { RelatedColumn } from "@/lib/column-display";
import { assessColumn, inlineColumnImage, koreanDate, newArticleSection, numberArticleSections } from "@/lib/adminColumns";
import { findAdRuleWarnings } from "@/lib/adRules";
import { concernKeys } from "@/lib/column-filters";
import { stripMotionMarkup } from "@/lib/motion";
import { saveColumn, uploadColumnImage } from "./columnActions";
import { AdminButton, AdminCard, AdminLink, AdminTooltip, Chip, StatusBadge } from "./ui";
import { ColumnImageDialog } from "./ColumnImageDialog";
import { EditorCoachmark } from "./EditorCoachmark";
import { usePublicationReceipt } from "./PublicationFeedback";
import styles from "./columnEditor.module.css";

type Phase = "saved" | "dirty" | "saving" | "error" | "conflict";

function atPath(column: Column, path: string) {
  const keys = path.split(".");
  const name = keys.pop()!;
  let container = column as unknown as Record<string, unknown>;
  for (const key of keys) container = container[key] as Record<string, unknown>;
  return { container, name };
}

function writeField(column: Column, path: string, value: string) {
  const { container, name } = atPath(column, path);
  container[name] = value;
}

function markWarnings(value: string) {
  const warnings = findAdRuleWarnings(value).sort((a, b) => a.index - b.index);
  if (!warnings.length) return value;
  let end = 0;
  const nodes = warnings.flatMap(({ index, match }) => {
    if (index < end) return [];
    const text = value.slice(end, index);
    end = index + match.length;
    return [text, <mark className={styles.adHighlight} key={index}>{match}</mark>];
  });
  return [...nodes, value.slice(end)];
}

function markText(value: string, rich: boolean) {
  if (!rich) return markWarnings(value);
  const hiddenWarning = !findAdRuleWarnings(value).length && findAdRuleWarnings(stripMotionMarkup(value)).length > 0;
  return hiddenWarning
    ? <mark className={styles.adHighlight}><InlineRichText value={value} showReview /></mark>
    : <InlineRichText value={value} showReview renderText={markWarnings} />;
}

function Field({ path, value, placeholder, kind = "text", onChange }: {
  path: string;
  value: string;
  placeholder: string;
  kind?: ColumnEditorFieldKind;
  onChange: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [selection, setSelection] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const inlineImage = kind === "imageCaption" ? inlineColumnImage.exec(value) : null;
  const shown = inlineImage?.[1] ?? (kind === "subheading" ? value.replace(/^###\s+/, "") : value);

  useLayoutEffect(() => {
    const element = textarea.current;
    if (!editing || !element || CSS.supports("field-sizing", "content")) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight + 2}px`;
  }, [editing, shown]);

  function update(next: string) {
    if (inlineImage) onChange(`![${next.replace(/[\]\r\n]/g, "")}](${inlineImage[2]})`);
    else if (kind === "subheading") onChange(`### ${next}`);
    else onChange(next);
  }

  function bold() {
    const target = textarea.current;
    if (!target) return;
    target.focus();
    const { selectionStart, selectionEnd } = target;
    const selected = shown.slice(selectionStart, selectionEnd);
    if (!selected || selected.includes("\n")) return;
    const before = shown.slice(0, selectionStart);
    const after = shown.slice(selectionEnd);
    if (before.endsWith("**") && after.startsWith("**")) {
      update(before.slice(0, -2) + selected + after.slice(2));
      requestAnimationFrame(() => target.setSelectionRange(selectionStart - 2, selectionEnd - 2));
    } else if (!selected.includes("*")) {
      update(before + "**" + selected + "**" + after);
      requestAnimationFrame(() => target.setSelectionRange(selectionStart + 2, selectionEnd + 2));
    }
  }

  function keyboard(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "b") return;
    event.preventDefault();
    bold();
  }

  const id = `column-field-${path}`;
  if (kind === "date") return (
    <input id={id} type="date" aria-label="감수일" value={value} className={styles.dateField}
      onChange={(event) => update(event.target.value)} />
  );
  function readSelection(target: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd } = target;
    setSelection(selectionStart < selectionEnd && !shown.slice(selectionStart, selectionEnd).includes("\n"));
  }

  function leaveField() {
    setEditing(false);
    setSelection(false);
  }

  if (editing) {
    const props = {
      id, "aria-label": placeholder, placeholder, value: shown, className: styles.inlineInput,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update(event.target.value),
    };
    return kind === "plain" || kind === "imageCaption" || kind === "subheading"
      ? <input {...props} autoFocus onBlur={leaveField} maxLength={path === "title" ? 180 : undefined} />
      : <span className={styles.activeField} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) leaveField();
      }}>
        <textarea {...props} autoFocus ref={textarea} rows={1} onKeyDown={keyboard}
          onSelect={(event) => readSelection(event.currentTarget)}
          onKeyUp={(event) => readSelection(event.currentTarget)}
          onPointerUp={(event) => readSelection(event.currentTarget)} />
        {selection ? <AdminTooltip className={styles.boldTool}>
          <button type="button" onPointerDown={(event) => event.preventDefault()} onClick={bold} aria-keyshortcuts="Meta+B Control+B">
            <strong>B</strong> 굵게 (⌘B)
          </button>
        </AdminTooltip> : null}
      </span>;
  }
  return (
    <button id={id} type="button" className={shown ? styles.inlineField : `${styles.inlineField} ${styles.placeholder}`}
      aria-label={shown ? `${placeholder} 편집` : placeholder} onClick={() => setEditing(true)}>
      {shown ? markText(shown, kind === "text") : placeholder}
    </button>
  );
}

async function uploadFile(file: File) {
  if (file.size <= 3.5 * 1024 * 1024) return file;
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image canvas is unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", .82));
    if (!blob || blob.size > 3.5 * 1024 * 1024 || blob.type !== "image/webp") throw new Error("Image is too large");
    return new File([blob], "column-image.webp", { type: blob.type });
  } finally {
    image.close();
  }
}

function goToField(path: string) {
  const sectionIndex = path.match(/^sections\.(\d+)/)?.[1];
  const target = document.getElementById(`column-field-${path}`)
    ?? (sectionIndex === undefined ? null : document.getElementById(`editor-section-${sectionIndex}`))
    ?? (path.startsWith("faqs") ? document.getElementById("qa") : document.getElementById("editor-sections"));
  const disclosure = target?.closest("details");
  if (disclosure) disclosure.open = true;
  target?.scrollIntoView({ block: "center", behavior: "auto" });
  target?.focus({ preventScroll: true });
}

export function ColumnEditor({ row, initialColumn, content, relatedColumns }: { row: ColumnRow; initialColumn: Column; content: SiteContent; relatedColumns: RelatedColumn[] }) {
  const router = useRouter();
  const setReceipt = usePublicationReceipt();
  const [column, setColumn] = useState<Column>(() => ({
    ...initialColumn, shortAnswer: initialColumn.shortAnswer ?? { eyebrow: "핵심 답변", title: "", body: [""] },
  }));
  const working = useRef<Column>(column);
  const lastSaved = useRef<Column>(column);
  const version = useRef(row.updated_at);
  const saving = useRef(false);
  const halted = useRef(false);
  const [phase, setPhase] = useState<Phase>("saved");
  const [savedAt, setSavedAt] = useState(row.updated_at);
  const [error, setError] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const sectionDrag = useRef<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const seoPath = `/admin/settings?tab=column&id=${row.id}`;
  const assessment = useMemo(() => assessColumn(column, koreanDate()), [column]);
  const concerns = getConcernItems(content);
  const aiReviewPath = column.draftOrigin ? assessment.placeholderPath : undefined;
  const blank = !initialColumn.sections.some((section) => section.kind !== "image" && (section.heading || section.body.some(Boolean)));
  const remaining = assessment.checks.filter((check) => !check.ok).length || Number(!assessment.ready);
  const status = phase === "saving" ? "저장 중…" : phase === "saved"
    ? `저장됨 · ${new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(savedAt))}`
    : "저장 안 됨";

  const change = (mutate: (draft: Column) => void) => {
    if (halted.current) return;
    const next = structuredClone(working.current);
    mutate(next);
    working.current = next;
    setColumn(next);
    if (!saving.current) {
      setError("");
      setPhase("dirty");
    }
  };

  const persist = useCallback(async (publish = false) => {
    if (saving.current || halted.current) return false;
    const snapshot = working.current;
    if (!publish && snapshot === lastSaved.current) return true;
    saving.current = true;
    setPhase("saving");
    setError("");
    try {
      const response = await saveColumn(row.id, version.current, snapshot, publish);
      if (!response.ok) {
        halted.current = Boolean(response.conflict);
        setPhase(response.conflict ? "conflict" : "error");
        setError(response.message);
        return false;
      }
      version.current = response.version;
      lastSaved.current = snapshot;
      setSavedAt(response.version);
      setPhase(working.current === snapshot ? "saved" : "dirty");
      if (response.publishedUrl) {
        setReceipt?.({ id: row.id, href: response.publishedUrl });
        router.push("/admin/columns");
      }
      return true;
    } catch {
      setPhase("error");
      setError("저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.");
      return false;
    } finally {
      saving.current = false;
    }
  }, [row.id, router, setReceipt]);

  useEffect(() => {
    if (phase !== "dirty") return;
    const timeout = window.setTimeout(() => void persist(), 2000);
    return () => window.clearTimeout(timeout);
  }, [column, persist, phase]);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (working.current === lastSaved.current && !saving.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file && !uploading && !halted.current) setSelectedImage(file);
  }

  async function insertImage(details: Pick<ColumnImageSection, "alt" | "caption" | "ratio">) {
    if (!selectedImage || uploading || halted.current) return "이미지 파일을 다시 선택해 주세요.";
    setUploading(true);
    try {
      const form = new FormData();
      form.set("image", await uploadFile(selectedImage));
      const result = await uploadColumnImage(row.id, form);
      if (!result.src) return result.message ?? "이미지를 올리지 못했습니다.";
      const { src, width, height } = result;
      change((draft) => { draft.sections.push({ kind: "image", src, ...details, width, height }); });
    } catch {
      return "이미지를 올리지 못했습니다. 파일 형식과 크기를 확인해 주세요.";
    } finally {
      setUploading(false);
    }
  }

  function moveSection(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || to >= working.current.sections.length) return;
    change((draft) => {
      const [section] = draft.sections.splice(from, 1);
      draft.sections.splice(to, 0, section);
      draft.sections = numberArticleSections(draft.sections);
    });
  }

  function field(path: string, value: string, placeholder: string, kind?: ColumnEditorFieldKind) {
    return <Field path={path} value={value} placeholder={placeholder} kind={kind} onChange={(next) => change((draft) => writeField(draft, path, next))} />;
  }

  function editList(path: string, operation: (items: string[]) => void) {
    change((draft) => {
      const { container, name } = atPath(draft, path);
      operation(container[name] as string[]);
    });
  }

  const editor: ColumnArticleEditor = {
    field,
    coachmark: blank ? <EditorCoachmark /> : null,
    imageWarning: (path) => <button className={styles.missingAlt} type="button" onClick={() => goToField(path)}>대체텍스트 없음</button>,
    lines(path, values, placeholder, tag) {
      const Item = tag === "paragraph" ? "p" : "li";
      return <>
        {(values.length ? values : [""]).map((value, index) =>
          <Item key={index}>
            {field(`${path}.${index}`, value, placeholder)}
            {values.length ? <button type="button" className={styles.inlineControl} aria-label={`${index + 1}번 줄 삭제`}
              onClick={() => editList(path, (items) => items.splice(index, 1))}>×</button> : null}
          </Item>)}
        <Item><button className={styles.inlineControl} type="button" onClick={() => editList(path, (items) => items.push(""))}>+ 한 줄 추가</button></Item>
      </>;
    },
    faq: {
      field,
      add: () => <AdminButton className={styles.dashedButton} type="button"
        onClick={() => change((draft) => { draft.faqs.push({ q: "", a: "" }); })}>+ 질문 추가</AdminButton>,
      remove: (index) => <button className={styles.inlineControl} type="button" aria-label={`질문 ${index + 1} 삭제`}
        onClick={() => change((draft) => { draft.faqs.splice(index, 1); })}>×</button>,
      review: (index) => <button className={styles.inlineControl} type="button"
        onClick={() => change((draft) => {
          draft.faqs[index].needsReview = undefined;
          draft.faqs[index].summaryNeedsReview = undefined;
        })}>FAQ 검토 완료</button>,
    },
    sectionControls(index) {
      return <div className={styles.sectionHandle} id={`editor-section-${index}`} tabIndex={-1} aria-label={`${index + 1}번 섹션 편집`}>
        <span className={styles.dragGrip} draggable aria-label="섹션 끌어서 이동" title="섹션 끌어서 이동"
          onDragStart={(event) => {
            sectionDrag.current = index;
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(index));
          }} onDragEnd={() => { sectionDrag.current = null; }}>⋮⋮</span>
        <button type="button" aria-label="섹션 위로" disabled={index === 0} onClick={() => moveSection(index, index - 1)}>↑</button>
        <button type="button" aria-label="섹션 아래로" disabled={index === column.sections.length - 1} onClick={() => moveSection(index, index + 1)}>↓</button>
        <button type="button" aria-label="섹션 삭제" onClick={() => {
          if (!window.confirm("이 섹션을 삭제할까요?")) return;
          change((draft) => {
            draft.sections.splice(index, 1);
            draft.sections = numberArticleSections(draft.sections);
          });
        }}>✕</button>
      </div>;
    },
    addSections: () => <div className={styles.blockControls}>
      <AdminButton className={styles.dashedButton} type="button" onClick={() => change((draft) => {
        draft.sections = numberArticleSections([...draft.sections, newArticleSection()]);
      })}>+ 섹션 추가</AdminButton>
      <AdminButton className={styles.dashedButton} type="button" disabled={uploading} onClick={() => picker.current?.click()}>{uploading ? "올리는 중…" : "+ 이미지 올리기 (대체텍스트·캡션 필수)"}</AdminButton>
      <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={selectImage} hidden />
    </div>,
    addBody: (index) => <button className={styles.inlineControl} type="button" onClick={() => editList(`sections.${index}.body`, (items) => items.push(""))}>+ 문단 추가</button>,
    removeBody: (sectionIndex, bodyIndex) => <button type="button" className={styles.inlineControl}
      aria-label={`${bodyIndex + 1}번 문단 삭제`} onClick={() => editList(`sections.${sectionIndex}.body`, (items) => items.splice(bodyIndex, 1))}>×</button>,
  };

  const unavailable = phase === "saving" || phase === "conflict" || uploading;

  return (
    <div className={styles.editor}>
      <header className={styles.editorToolbar}>
        <AdminLink variant="ghost" href="/admin/columns" onClick={(event) => {
          if (working.current !== lastSaved.current && !window.confirm("저장되지 않은 수정 내용이 있습니다. 칼럼 목록으로 이동할까요?")) event.preventDefault();
        }}>← 칼럼 목록</AdminLink>
        <span role="status" className={styles.saveStatus}><i aria-hidden="true" data-phase={phase} />{status}</span>
        <div className={styles.toolbarActions}>
          <AdminButton variant="ghost" disabled={unavailable} onClick={async () => {
            if (await persist()) router.push(`/admin/columns/${row.id}/preview`);
          }}>미리보기</AdminButton>
          <AdminButton disabled={unavailable} onClick={() => void persist()}>임시저장</AdminButton>
          <div className={styles.publishAction}>
            <AdminButton variant="primary" disabled={unavailable || (!assessment.ready && !aiReviewPath)} onClick={() => {
              if (aiReviewPath) {
                setError("[원장 확인] 항목을 모두 확인하고 수정한 뒤 발행해 주세요.");
                goToField(aiReviewPath);
                return;
              }
              void persist(true);
            }}
              aria-describedby={remaining ? "publish-remaining" : undefined}>발행하기</AdminButton>
            {remaining ? <AdminTooltip id="publish-remaining" className={styles.remainingTip}>
              {remaining}개 항목을 해결해야 발행할 수 있어요.
            </AdminTooltip> : null}
          </div>
        </div>
      </header>
      {error ? <div role="alert" className={styles.editorNotice}>{error}{phase === "conflict" ? <button type="button" onClick={() => {
        if (window.confirm("현재 창의 수정 내용을 버리고 새로고침할까요?")) {
          lastSaved.current = working.current;
          window.location.reload();
        }
      }}>새로고침</button> : null}</div> : null}
      {column.draftOrigin ? <p className={styles.aiDraftNotice}>
        AI 초안 — [원장 확인] 항목을 확인한 뒤 발행하세요{column.draftOrigin === "ai-preview" ? " · 미리보기 모드" : null}
      </p> : null}
      {selectedImage ? <ColumnImageDialog file={selectedImage} onClose={() => setSelectedImage(null)} onInsert={insertImage} /> : null}
      <div className={styles.editorLayout}>
        <div className={styles.editorCanvas} data-admin-article-editor onClickCapture={(event) => {
          if (event.target instanceof Element) {
            const link = event.target.closest("a[href]");
            if (link && !link.getAttribute("href")?.startsWith("#")) event.preventDefault();
          }
        }} onSubmitCapture={(event) => event.preventDefault()}
          onDragOver={(event) => {
            if (sectionDrag.current !== null && event.target instanceof Element && event.target.closest("[data-admin-section]")) {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
            }
          }}
          onDrop={(event) => {
            const from = sectionDrag.current;
            const target = event.target instanceof Element ? event.target.closest("[data-admin-section]") : null;
            if (from === null || !target) return;
            event.preventDefault();
            sectionDrag.current = null;
            moveSection(from, Number(target.getAttribute("data-admin-section")));
          }}>
          <ColumnArticle column={column} content={content} mode="preview" editor={editor} showReview relatedColumns={relatedColumns} />
        </div>
        <aside className={styles.publishPanel} aria-label="발행 점검">
          <AdminCard heading="발행 설정" className={styles.publishSettings}>
            <fieldset>
              <legend>카테고리</legend>
              <div>{categories.map(({ slug, name }) => <Chip key={slug} name="publish-category" type="radio"
                value={slug} checked={column.categorySlug === slug}
                onChange={() => change((draft) => { draft.categorySlug = slug; })}>{name}</Chip>)}</div>
            </fieldset>
            <fieldset>
              <legend>피부 고민 <small>여러 개 선택</small></legend>
              <div>{concernKeys.map((key, index) => <Chip key={key} checked={column.concerns.includes(key)} onChange={(event) => {
                const checked = event.currentTarget.checked;
                change((draft) => {
                  draft.concerns = checked ? [...draft.concerns, key] : draft.concerns.filter((concern) => concern !== key);
                });
              }}>{concerns[index]?.name ?? key}</Chip>)}</div>
            </fieldset>
          </AdminCard>
          <AdminCard heading="발행 전 확인" actions={remaining ? <StatusBadge status="draft">{remaining}개 남음</StatusBadge> : null}>
            <ul>{assessment.checks.filter((check) => check.label !== "의료광고 표현 점검").map((check) => {
              const state = check.ok ? "complete" : check.path === "title" || check.path === "shortAnswer.title" ||
                check.path === "sections" && check.label === "본문 1개 이상" || check.path === "faqs" || check.path === "reviewedAt" ? "empty" : "invalid";
              return <li key={check.label}>
                <button type="button" className={styles.checkRow} onClick={() => goToField(check.path)}>
                  <span className={styles.checkIcon} data-state={state} aria-hidden="true">{state === "complete" ? "✓" : state === "invalid" ? "✕" : ""}</span>
                  <span>{check.label}</span>
                  <span data-state={state}>{state === "complete" ? "완료" : state === "empty" ? "비어 있음"
                    : check.label === "이미지 대체텍스트·캡션" && assessment.imageIssues.length ? `${assessment.imageIssues.length}개 확인 →` : "확인 필요 →"}</span>
                </button>
              </li>;
            })}</ul>
          </AdminCard>
          <AdminCard heading="자동 저장" className={styles.autosave}>
            <p>입력을 멈추고 2초 뒤 저장됩니다. 저장된 내용은 창을 닫아도 남습니다.</p>
          </AdminCard>
          <AdminCard heading={`의료광고 표현 점검${assessment.warnings.length ? ` · ${assessment.warnings.length}건` : ""}`}
            className={assessment.warnings.length ? styles.adCheck : undefined}>
            {assessment.warnings.length ? <ul className={styles.warningList} aria-label="검토할 의료광고 표현">{assessment.warnings.map((warning) => (
              <li key={`${warning.path}-${warning.term}`}>
                <mark className={styles.adHighlight}>{warning.match}</mark>
                <p>{warning.reason}</p>
                {warning.suggestion ? <p>예: {warning.suggestion}</p> : null}
                <button type="button" onClick={() => goToField(warning.path)}>본문 위치로 이동 →</button>
              </li>
            ))}</ul> : <p>쓰는 동안 자동으로 확인합니다. 아직 걸린 표현이 없습니다.</p>}
          </AdminCard>
          <AdminCard heading="검색 노출">
            <p>제목·설명은 본문에서 자동으로 만듭니다.</p>
            <Link href={seoPath} prefetch={false} onNavigate={(event) => {
              if (!uploading && !saving.current && working.current === lastSaved.current) return;
              event.preventDefault();
              if (!uploading && !saving.current) {
                void persist().then((saved) => {
                  if (saved && working.current === lastSaved.current) router.push(seoPath);
                });
              }
            }}>직접 수정하기</Link>
          </AdminCard>
        </aside>
      </div>
    </div>
  );
}
