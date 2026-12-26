"use client";

// Node views for the column editor. Every block is drawn with the public
// column page's own markup and CSS (app/column/[slug]/page.module.css), so
// the editing canvas looks exactly like the published article. Plain DOM is
// used where ProseMirror owns the text (contentDOM sits directly where the
// public page puts the text), and small React islands draw the parts around
// it (cover photo, byline, video, figures, tables, FAQ).

import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { NodeView, ViewMutationRecord } from "@tiptap/pm/view";
import type { Column, ColumnFigureImage } from "@/content/types";
import type { SiteContent } from "@/content/site-content-types";
import { getImage } from "@/content/site-content-types";
import { ImageSlot } from "@/components/ImageSlot";
import { ColumnVideoHero } from "@/components/ColumnVideoHero";
import { LayerDiagram } from "@/components/LayerDiagram";
import { sizedColumnFigure } from "@/lib/columnWebzine";
import { resolveCompareMix } from "@/lib/columnCompareMix";
import { ColumnCompareMix } from "@/components/ColumnCompareMix";
import { ColumnSentenceText, CompareBodyText } from "@/components/motion/HighlightedText";
import { ColumnTable } from "@/components/ColumnTable";
import { getColumnCover } from "@/lib/column-cover";
import { withoutReviewMarkers } from "@/lib/columnTextLayout";
import { typographyCss } from "@/lib/columnTypography";
import page from "@/app/column/[slug]/page.module.css";
import faqStyles from "@/components/FaqList.module.css";
import ui from "./columnEditorV2.module.css";

export type ColumnPageContext = {
  column: Column;
  content: SiteContent;
  categoryEn: string;
  years: string;
  trustChips: string[];
  keys: string[];
  verdictNames: string[];
  primaryTreatmentName?: string;
  faq: { eyebrow: string; title: string; meta: string; answerLabel: string };
  tableHint: string;
  actions: {
    changeCover: () => void;
    changeVideo: () => void;
    editFigure: (pos: number) => void;
    cropFigure: (pos: number) => void;
    replaceFigure: (pos: number) => void;
    requestDelete: (from: number, to: number, type: string, preview?: string) => void;
  };
};

type PageStore = { context: ColumnPageContext | null; listeners: Set<() => void> };
export function pageStore(editor: Editor): PageStore {
  const storage = editor.storage as unknown as Record<string, PageStore>;
  storage.columnPage ??= { context: null, listeners: new Set() };
  return storage.columnPage;
}
export function setColumnPageContext(editor: Editor, context: ColumnPageContext) {
  const store = pageStore(editor);
  store.context = context;
  for (const listener of store.listeners) listener();
}

type ViewProps = { node: PMNode; editor: Editor; getPos: () => number | undefined };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", attrs: Record<string, string> = {}) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
}
const chrome = (element: HTMLElement) => { element.contentEditable = "false"; return element; };
const interactive = (target: EventTarget | null) => target instanceof Element && !!target.closest("input,textarea,select,button,a,label,[data-editor-stop]");

export function styleText(value: unknown) {
  const css = typographyCss(value as Parameters<typeof typographyCss>[0]);
  if (!css) return "";
  return Object.entries(css).flatMap(([key, field]) => field === undefined ? [] : [`${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${field}`]).join(";");
}

class Island {
  private root: Root;
  constructor(public element: HTMLElement) { this.root = createRoot(element); }
  render(node: ReactNode) { this.root.render(node); }
  destroy() { const root = this.root; setTimeout(() => root.unmount()); }
}

// Shared behavior: chrome around the text is not ProseMirror's business.
abstract class ColumnView implements NodeView {
  dom!: HTMLElement;
  contentDOM?: HTMLElement;
  protected unsubscribe?: () => void;
  constructor(protected props: ViewProps) {}
  get node() { return this.props.node; }
  get context() { return pageStore(this.props.editor).context; }
  protected subscribe(listener: () => void) {
    const store = pageStore(this.props.editor);
    store.listeners.add(listener);
    this.unsubscribe = () => store.listeners.delete(listener);
  }
  update(node: PMNode) {
    if (node.type !== this.props.node.type) return false;
    this.props = { ...this.props, node };
    this.refresh();
    return true;
  }
  refresh() {}
  stopEvent(event: Event) {
    if (this.contentDOM?.contains(event.target as Node)) return false;
    return interactive(event.target);
  }
  ignoreMutation(mutation: ViewMutationRecord) {
    if (mutation.type === "selection") return false;
    if (!this.contentDOM) return true;
    return !this.contentDOM.contains(mutation.target) || (mutation.target === this.contentDOM && mutation.type === "attributes");
  }
  destroy() { this.unsubscribe?.(); }
}

function markEmpty(element: HTMLElement, node: PMNode, placeholder: string) {
  if (node.content.size) { element.removeAttribute("data-editor-empty"); return; }
  element.setAttribute("data-editor-empty", "");
  element.setAttribute("data-placeholder", placeholder);
}

/* Hero: cover photo, category line, title (editable) and byline. */
export class HeroView extends ColumnView {
  private img: HTMLImageElement;
  private issue: HTMLElement;
  private byline: Island;
  constructor(props: ViewProps) {
    super(props);
    this.dom = el("header", page.articleCover, { "data-detail-hero": "" });
    const figure = chrome(el("figure", page.coverBanner));
    this.img = el("img", "", { alt: "" });
    Object.assign(this.img.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
    figure.append(this.img);
    const button = chrome(el("button", ui.coverButton, { type: "button", "data-editor-aid": "" }));
    button.textContent = "배경 사진 바꾸기";
    button.addEventListener("click", () => this.context?.actions.changeCover());
    const inner = el("div", page.articleCoverInner);
    const box = el("div", page.titleBox);
    this.issue = chrome(el("div", page.issueLine));
    this.contentDOM = el("h1");
    const bylineRow = chrome(el("div", page.bylineRow));
    this.byline = new Island(bylineRow);
    box.append(this.issue, this.contentDOM, bylineRow);
    inner.append(box);
    this.dom.append(figure, button, inner);
    this.subscribe(() => this.refresh());
    this.refresh();
  }
  refresh() {
    const context = this.context;
    markEmpty(this.contentDOM!, this.node, "질문형 제목을 입력하세요.");
    this.contentDOM!.setAttribute("style", styleText(this.node.attrs.typography));
    if (!context) return;
    const { column, content, years } = context;
    const cover = getColumnCover(column);
    if (this.img.getAttribute("src") !== cover) this.img.src = cover;
    this.issue.replaceChildren(...[context.categoryEn, "·", `${column.readMinutes} MIN READ`].map((text, index) => {
      const span = el("span", "", index === 1 ? { "aria-hidden": "true" } : {});
      span.textContent = text;
      return span;
    }));
    const date = (value: string) => value.slice(0, 10).replace(/-/g, ".");
    const segments = [
      column.publishedAt ? <>작성 <time dateTime={column.publishedAt}>{date(column.publishedAt)}</time></> : null,
      column.updatedAt && column.updatedAt !== column.publishedAt ? <>업데이트 <time dateTime={column.updatedAt}>{date(column.updatedAt)}</time></> : null,
      <>{column.readMinutes}분 읽기</>,
    ].filter((segment) => segment !== null);
    const photo = getImage(content, "home.doctor.photo");
    this.byline.render(<div className={page.byline}>
      <ImageSlot className={page.avatar} label="" alt={photo.alt} image={photo} sizes="52px" />
      <div>
        <p><b>언주역 글로리의원 이호 대표원장</b><span className={page.bylineExperience}>(피부미용진료 {years}년)이</span> 직접 답했습니다</p>
        <small className={page.dateLine}>{segments.map((segment, index) => <Fragment key={index}><span className={page.dateSegment}>{segment}{index < segments.length - 1 ? " ·" : null}</span>{index < segments.length - 1 ? " " : null}</Fragment>)}</small>
      </div>
    </div>);
  }
  destroy() { super.destroy(); this.byline.destroy(); }
}

function chunk(kind: string) {
  const layout = el("div", page.bodyLayout, { "data-editor-chunk": kind });
  const article = el("article", page.article);
  layout.append(article);
  return { layout, article };
}

/* Trust chips, the short answer (editable) and the vertical video beside it. */
export class AnswerView extends ColumnView {
  private lead: HTMLElement;
  private chips: HTMLElement;
  private row: HTMLElement;
  private video: HTMLElement;
  private videoIsland: Island;
  constructor(props: ViewProps) {
    super(props);
    const { layout, article } = chunk("answer");
    this.dom = layout;
    this.lead = el("div", page.answerLead);
    this.chips = chrome(el("div", page.trustChips));
    this.row = el("div", page.answerRow);
    this.contentDOM = el("section", page.shortAnswer, { id: "ans" });
    this.video = chrome(el("div", page.answerVideo));
    this.videoIsland = new Island(this.video);
    this.row.append(this.contentDOM);
    this.lead.append(this.chips, this.row);
    article.append(this.lead);
    this.subscribe(() => this.refresh());
    this.refresh();
  }
  refresh() {
    const context = this.context;
    if (!context) return;
    const video = context.column.video?.src ? context.column.video : undefined;
    this.lead.setAttribute("data-answer-layout", video ? "split" : "single");
    this.chips.hidden = !context.trustChips.length;
    this.chips.replaceChildren(...context.trustChips.map((chip) => { const span = el("span"); span.textContent = chip; return span; }));
    if (video) {
      if (!this.video.isConnected) this.row.append(this.video);
      this.videoIsland.render(<>
        <ColumnVideoHero src={video.src} poster={video.poster} title={video.title} transcript={video.transcript} duration={video.duration} kicker={`DOCTOR'S ANSWER${video.duration ? ` · ${video.duration}` : ""}`} />
        <button type="button" className={ui.mediaButton} data-editor-aid="" onClick={() => context.actions.changeVideo()}>영상 바꾸기</button>
      </>);
    } else if (this.video.isConnected) this.video.remove();
  }
  destroy() { super.destroy(); this.videoIsland.destroy(); }
}

/* Key summary points (editable) and the CONTENTS box. */
export class SummaryView extends ColumnView {
  constructor(props: ViewProps) {
    super(props);
    const { layout, article } = chunk("summary");
    this.dom = layout;
    const section = el("section", page.quickAnswer, { id: "a30" });
    const copy = el("div", page.quickCopy);
    const label = chrome(el("span"));
    label.textContent = "핵심 요약 · 원장이 직접 답합니다";
    this.contentDOM = el("ul", page.quickPoints, { id: "summary" });
    copy.append(label, this.contentDOM);
    const contents = chrome(el("nav", page.contentsBox, { "aria-label": "이 글의 목차", "data-editor-contents": "" }));
    section.append(copy, contents);
    article.append(section);
  }
}

/* One numbered section; its blocks are direct children like on the page. */
export class SectionView extends ColumnView {
  constructor(props: ViewProps) {
    super(props);
    const { layout, article } = chunk("section");
    this.dom = layout;
    const sections = el("div", page.sections);
    this.contentDOM = el("section", page.articleSection, { id: String(props.node.attrs.meta?.id ?? "") });
    sections.append(this.contentDOM);
    article.append(sections);
  }
  update(node: PMNode) {
    if (!super.update(node)) return false;
    this.contentDOM!.id = String(node.attrs.meta?.id ?? "");
    return true;
  }
}

/* Section number, English label and heading. */
export class SectionHeaderView extends ColumnView {
  private input: HTMLInputElement;
  private labelText: HTMLElement;
  private editing = false;
  constructor(props: ViewProps) {
    super(props);
    this.dom = el("div", ui.sectionHead, { "data-editor-section-head": "" });
    const marker = chrome(el("div", page.sectionMarker));
    const number = el("span", "", { "data-section-number": "", "data-editor-section-no": "" });
    const label = el("b");
    this.input = el("input", ui.inlineInput, { "aria-label": "영문 섹션 라벨", placeholder: "ENGLISH LABEL" });
    this.input.addEventListener("input", () => {
      const pos = this.props.getPos();
      if (pos === undefined) return;
      const { state, view } = this.props.editor;
      view.dispatch(state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, en: this.input.value }));
    });
    // The label reads as on the page; clicking it turns it into the field.
    this.labelText = el("span", ui.editableView, { role: "button", tabindex: "0", "aria-label": "영문 섹션 라벨 수정" });
    const edit = () => { this.editing = true; this.refresh(); this.input.focus(); };
    this.labelText.addEventListener("click", edit);
    this.labelText.addEventListener("focus", edit);
    this.input.addEventListener("blur", () => { this.editing = false; this.refresh(); });
    label.append(this.labelText, this.input);
    marker.append(number, label);
    this.contentDOM = el("h2");
    this.dom.append(marker, this.contentDOM);
    this.refresh();
  }
  refresh() {
    if (document.activeElement !== this.input) this.input.value = this.node.attrs.en ?? "";
    this.input.size = Math.max(4, (this.input.value || this.input.placeholder).length + 1);
    const showField = this.editing || !this.input.value.trim();
    this.input.hidden = !showField;
    this.input.toggleAttribute("data-editor-aid", !this.input.value.trim());
    this.labelText.hidden = showField;
    this.labelText.textContent = this.input.value;
    markEmpty(this.contentDOM!, this.node, "소제목을 입력하세요.");
    this.contentDOM!.setAttribute("style", styleText(this.node.attrs.typography));
  }
}

/* Auto-growing field that looks like the text it edits. */
function Field({ value, onChange, placeholder, multiline = false, className = "", label, autoFocus = false, onBlur }: { value: string; onChange: (value: string) => void; placeholder: string; multiline?: boolean; className?: string; label?: string; autoFocus?: boolean; onBlur?: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const area = ref.current;
    if (!area) return;
    area.style.height = "auto";
    area.style.height = `${area.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} rows={1} className={`${ui.inlineField} ${className}`} aria-label={label ?? placeholder} value={value} placeholder={placeholder} autoFocus={autoFocus} onBlur={onBlur} data-editor-aid={value.trim() ? undefined : ""}
    onKeyDown={(event) => { if (!multiline && event.key === "Enter") event.preventDefault(); }}
    onChange={(event) => onChange(multiline ? event.target.value : event.target.value.replace(/\n/g, " "))} />;
}

// Text inside figures, tables and cards: drawn exactly as the page draws it
// (same element, same line breaks) and turned into a text field in the same
// spot when clicked or focused.
function EditableText({ value, onChange, placeholder, view, empty, multiline = false, label, className = "" }: { value: string; onChange: (value: string) => void; placeholder: string; view?: ReactNode; empty?: ReactNode; multiline?: boolean; label?: string; className?: string }) {
  const [editing, setEditing] = useState(false);
  if (editing || (!value.trim() && empty === undefined)) return <Field className={className} value={value} placeholder={placeholder} label={label} multiline={multiline} autoFocus={editing} onBlur={() => setEditing(false)} onChange={onChange} />;
  return <span className={ui.editableView} data-editor-stop role="button" tabIndex={0} aria-label={label ?? placeholder} onFocus={() => setEditing(true)} onClick={() => setEditing(true)}>{value.trim() ? view ?? value : empty}</span>;
}

type AtomData = Record<string, unknown>;
type AtomProps = { data: AtomData; update: (data: AtomData) => void; context: ColumnPageContext; number: number; first: boolean; pos: number; selected: boolean };

function FigureIsland({ data, update, context, number, pos, selected }: AtomProps) {
  if ((data as { kind?: string }).kind === "layers") {
    return <><LayerDiagram caption={`그림 ${number}. ${String(data.caption ?? "")}`} />
      <p className={ui.figureCaptionEdit}><Field value={String(data.caption ?? "")} placeholder="도해 캡션을 입력하세요." onChange={(caption) => update({ ...data, caption })} /></p></>;
  }
  const figure = sizedColumnFigure(data as unknown as ColumnFigureImage);
  const size = figure.size ?? "body";
  const pins = figure.pins ?? [];
  return <figure className={`${page.webzineFigure} ${size === "wide" ? page.wide : size === "small" ? page.smallFigure : ""}`} data-column-figure={number} data-figure-size={size}>
    <div className={page.figureImage}>
      <div className={page.figureMedia}>
        {/* The editor shows the stored asset as-is; the page uses the same file. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={figure.src} alt={figure.alt || figure.caption} width={figure.width || 1200} height={figure.height || 900} draggable={false} />
      </div>
      {pins.map((pin, index) => <span aria-hidden="true" className={page.figurePin} key={index} style={{ left: `${pin.x}%`, top: `${pin.y}%` }}>{index + 1}</span>)}
      <div className={ui.mediaButtons} data-editor-aid="">
        <button type="button" className={ui.mediaButton} onClick={() => context.actions.replaceFigure(pos)}>바꾸기</button>
        <button type="button" className={ui.mediaButton} onClick={() => context.actions.cropFigure(pos)}>자르기</button>
        <button type="button" className={ui.mediaButton} onClick={() => context.actions.editFigure(pos)}>크기·핀·대체텍스트</button>
      </div>
    </div>
    <figcaption>
      <span><b>그림 {number}.</b> <EditableText value={figure.caption} placeholder="캡션을 입력하세요." label="그림 캡션" onChange={(caption) => update({ ...data, caption, alt: !data.alt || data.alt === data.caption ? caption : data.alt })} />{figure.aiGenerated ? " · AI 생성 이미지" : ""}</span>
      {figure.source?.trim() || selected ? <small className={figure.source?.trim() ? undefined : ui.sourceLine}>자료: <EditableText value={figure.source ?? ""} placeholder="출처 입력" label="그림 출처" onChange={(source) => update({ ...data, source })} /></small> : null}
    </figcaption>
    {pins.length ? <ol className={page.figureLegend}>{pins.map((pin, index) => <li key={index}><b>{index + 1}</b><span>{pin.label}</span></li>)}</ol> : null}
  </figure>;
}

function TableIsland({ data, update, context, selected }: AtomProps) {
  const table = data as unknown as { caption?: string; head: string[]; rows: string[][] };
  const setHead = (index: number, value: string) => update({ ...data, head: table.head.map((cell, i) => i === index ? value : cell) });
  const setCell = (row: number, column: number, value: string) => update({ ...data, rows: table.rows.map((cells, r) => r === row ? table.head.map((_, c) => c === column ? value : cells[c] ?? "") : cells) });
  const caption = table.caption?.trim() || selected ? <EditableText value={table.caption ?? ""} placeholder="표 설명을 입력하세요." onChange={(value) => update({ ...data, caption: value })} /> : null;
  return <>
    <ColumnTable table={table} primary={context.primaryTreatmentName ?? "__"} hint={context.tableHint} caption={caption}
      editField={({ row, column, value, head }) => <EditableText value={value} placeholder={head ? "제목" : "—"} empty="—" multiline={!head} onChange={(next) => head ? setHead(column, next) : setCell(row, column, next)} />} />
    {selected ? <div className={ui.tableTools}>
      <button type="button" onClick={() => update({ ...data, rows: [...table.rows, table.head.map(() => "")] })}>+ 행 추가</button>
      <button type="button" onClick={() => update({ ...data, head: [...table.head, ""], rows: table.rows.map((row) => [...row, ""]) })}>+ 열 추가</button>
    </div> : null}
  </>;
}

function CalloutIsland({ data, update, context }: AtomProps) {
  const card = data as unknown as { eyebrow: string; title: string; body: string };
  return <>
    <span><EditableText value={card.eyebrow} placeholder="LABEL" onChange={(eyebrow) => update({ ...card, eyebrow })} /></span>
    <h3><EditableText value={card.title} placeholder="제목을 입력하세요." multiline onChange={(title) => update({ ...card, title })} /></h3>
    <p><EditableText value={card.body} placeholder="내용을 입력하세요." multiline onChange={(body) => update({ ...card, body })}
      view={<ColumnSentenceText value={withoutReviewMarkers(card.body)} lineBlocks={false} reader boldKeys={context.keys} />} /></p>
  </>;
}

// Compare card text: shown with the public page's line breaks, and turned
// into the text field in the same spot when clicked or focused.
function CompareBodyField({ value, onChange, keys }: { value: string; onChange: (value: string) => void; keys: string[] }) {
  const [editing, setEditing] = useState(false);
  if (editing || !value.trim()) return <Field className={ui.compareBodyField} value={value} placeholder="내용을 입력하세요." multiline autoFocus={editing} onBlur={() => setEditing(false)} onChange={onChange} />;
  return <span className={ui.compareBodyView} data-editor-stop role="button" tabIndex={0} aria-label="비교 내용 수정" onFocus={() => setEditing(true)} onClick={() => setEditing(true)}><CompareBodyText value={withoutReviewMarkers(value)} reader boldKeys={keys} /></span>;
}

function TwoCardsIsland({ data, update, context }: AtomProps) {
  const items = (data.items as { eyebrow: string; title: string; body: string }[]) ?? [];
  // Same card as the public page: the device row follows the text being typed.
  return <>{items.map((item, index) => {
    const change = (next: { eyebrow: string; title: string; body: string }) => update({ ...data, items: items.map((value, i) => i === index ? next : value) });
    return <article key={index}>
      <span><EditableText value={item.eyebrow} placeholder="LABEL" onChange={(eyebrow) => change({ ...item, eyebrow })} /></span>
      <h3><EditableText value={item.title} placeholder="제목을 입력하세요." multiline onChange={(title) => change({ ...item, title })} /></h3>
      <ColumnCompareMix mix={resolveCompareMix(item.body, context.content)} />
      <p><CompareBodyField value={item.body} keys={context.keys} onChange={(body) => change({ ...item, body })} /></p>
    </article>;
  })}</>;
}

function FaqIsland({ data, update, context, number, first }: AtomProps) {
  const faq = data as { q?: string; a?: string; summary?: string; needsReview?: boolean; summaryNeedsReview?: boolean };
  return <>
    {first ? <header><div><span>{context.faq.eyebrow}</span><h2>{context.column.faqTitle ?? context.faq.title}</h2></div><b className={page.faqMeta}>{context.faq.meta}</b></header> : null}
    <div className={`${faqStyles.list} ${faqStyles.magazine} ${faqStyles.article}`} data-editor-faq-first={first ? "" : undefined}>
      <article className={`${faqStyles.item} ${faqStyles.open}`}>
        <div className={faqStyles.summary}>
          <span className={faqStyles.number}>{String(number).padStart(2, "0")}</span>
          <span className={faqStyles.question}><Field value={faq.q ?? ""} placeholder="질문을 입력하세요." onChange={(q) => update({ ...data, q })} /></span>
          <span className={faqStyles.toggle} aria-hidden="true">−</span>
        </div>
        <div className={faqStyles.answerWrap}>
          <div className={faqStyles.answer}>
            <span>{context.faq.answerLabel}</span>
            {faq.summary !== undefined ? <p><Field value={faq.summary} placeholder="답변 요약을 입력하세요." multiline onChange={(summary) => update({ ...data, summary })} /></p> : null}
            <p><Field value={faq.a ?? ""} placeholder={faq.needsReview ? "[원장 확인] 답변을 입력하세요." : "답변을 입력하세요."} multiline onChange={(a) => update({ ...data, a })} /></p>
            {faq.a?.trim() && faq.needsReview ? <label className={ui.reviewCheck}><input type="checkbox" checked={false} onChange={() => update({ ...data, needsReview: false })} /> 답변 원장 확인</label> : null}
            {faq.summary && faq.summaryNeedsReview ? <label className={ui.reviewCheck}><input type="checkbox" checked={false} onChange={() => update({ ...data, summaryNeedsReview: false })} /> 요약 원장 확인</label> : null}
          </div>
        </div>
      </article>
    </div>
  </>;
}

const atomIslands: Record<string, (props: AtomProps) => ReactNode> = {
  columnFigure: FigureIsland, comparisonTable: TableIsland, calloutCard: CalloutIsland, twoCards: TwoCardsIsland, columnFaq: FaqIsland,
};

/* Data blocks: figure, table, callout, two cards and FAQ. */
export class AtomView extends ColumnView {
  private island?: Island;
  private selected = false;
  constructor(props: ViewProps) {
    super(props);
    const type = props.node.type.name;
    const pos = props.getPos();
    const atDoc = pos !== undefined && props.editor.state.doc.resolve(pos).parent.type.name === "doc";
    let host: HTMLElement;
    if (type === "columnDivider") {
      this.dom = el("hr", page.columnDivider, { "data-editor-atom": type });
      return;
    }
    if (type === "columnFaq") {
      this.dom = el("section", page.faqBand, { "data-editor-faq": "" });
      host = el("div", `${page.lowerWrap} ${page.faqBandInner}`);
      this.dom.append(host);
    } else if (type === "columnFigure" && atDoc) {
      const { layout, article } = chunk("figure");
      const sections = el("div", page.sections);
      host = el("div", page.imageOnlyObserver);
      sections.append(host);
      article.append(sections);
      this.dom = layout;
    } else if (type === "columnFigure") {
      host = this.dom = el("div", props.node.attrs.data?.kind === "layers" ? `${page.figureMotion} ${page.wide}` : page.inlineFigure);
    } else if (type === "comparisonTable") host = this.dom = el("div", page.tableViewport);
    else if (type === "calloutCard") host = this.dom = el("aside", page.callout);
    else host = this.dom = el("div", page.twoCol);
    this.dom.setAttribute("data-editor-atom", type);
    this.dom.contentEditable = "false";
    this.island = new Island(host);
    this.subscribe(() => this.refresh());
    this.refresh();
  }
  private ordinal() {
    const pos = this.props.getPos();
    const type = this.node.type.name;
    let number = 0, first = true, previous: string | undefined;
    this.props.editor.state.doc.descendants((node, at) => {
      if (pos === undefined || at > pos) return false;
      if (node.type.name === type) { number++; if (at === pos) first = previous !== type; }
      if (type === "columnFaq" && at < pos && node.isBlock && this.props.editor.state.doc.resolve(at).depth === 0) previous = node.type.name;
      return type === "columnFaq" ? false : true;
    });
    return { number: Math.max(1, number), first };
  }
  refresh() {
    const context = this.context;
    const Island = atomIslands[this.node.type.name];
    if (!this.island || !context || !Island) return;
    const pos = this.props.getPos() ?? 0;
    const { number, first } = this.ordinal();
    const update = (data: AtomData) => {
      const at = this.props.getPos();
      if (at === undefined) return;
      const { state, view } = this.props.editor;
      view.dispatch(state.tr.setNodeMarkup(at, undefined, { ...this.node.attrs, data }));
    };
    this.island.render(<Island data={this.node.attrs.data ?? {}} update={update} context={context} number={number} first={first} pos={pos} selected={this.selected} />);
  }
  selectNode() { this.selected = true; this.dom.classList.add(ui.selectedBlock); this.refresh(); }
  deselectNode() { this.selected = false; this.dom.classList.remove(ui.selectedBlock); this.refresh(); }
  stopEvent(event: Event) {
    // Undo and redo also work while a block's own button has the focus, as
    // it does after its window closes.
    if (event instanceof KeyboardEvent && (event.metaKey || event.ctrlKey) && /^[zy]$/i.test(event.key) && event.target instanceof HTMLButtonElement) return false;
    return interactive(event.target);
  }
  ignoreMutation() { return true; }
  destroy() { super.destroy(); this.island?.destroy(); }
}

// After each change: section numbers, CONTENTS links and figure/FAQ
// numbering follow the document order, as on the published page.
export function refreshOrdering(editor: Editor) {
  const root = editor.view.dom;
  const headings: { id: string; label: string }[] = [];
  let no = 0;
  editor.state.doc.forEach((node) => {
    if (node.type.name !== "columnSection") return;
    no++;
    const header = node.firstChild;
    headings.push({ id: String(node.attrs.meta?.id ?? ""), label: `${String(no).padStart(2, "0")} ${(header ? header.textBetween(0, header.content.size, "", "\n") : "").replace(/\n/g, " ")}` });
  });
  root.querySelectorAll<HTMLElement>("[data-editor-section-no]").forEach((span, index) => { span.textContent = String(index + 1).padStart(2, "0"); });
  root.querySelectorAll<HTMLElement>("[data-editor-contents]").forEach((nav) => {
    nav.hidden = !headings.length;
    const title = el("b");
    title.textContent = "CONTENTS";
    nav.replaceChildren(title, ...headings.map(({ id, label }) => { const link = el("a", "", { href: `#${id}` }); link.textContent = label; return link; }));
  });
  for (const listener of pageStore(editor).listeners) listener();
}
