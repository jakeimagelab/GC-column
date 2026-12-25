"use server";

import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCategory, getTreatment } from "@/content/treatments";
import type { Column, ColumnSection, ColumnFigureCrop, ColumnFigureImage, ColumnFigureDetails } from "@/content/types";
import { concernKeys } from "@/lib/column-filters";
import { columnDefaults, inlineColumnImage, koreanDate, newColumn, normalizeForPublication, numberArticleSections } from "@/lib/adminColumns";
import { columnPublishIssues } from "@/lib/columnPublishCheck";
import { createPreviewDraft, readPreviewDraft, savePreviewDraft } from "@/lib/adminPreviewDrafts";
import { isAdminPreview } from "@/lib/adminPreview";
import { adminSession, readAdminColumn, readNextColumnNumber } from "@/lib/adminColumnStore";
import { aiDraftConfig, aiDraftToColumn, requestAiDraft } from "@/lib/aiColumnDraft";
import { imageApiKey } from "@/lib/aiColumnImages";
import { reserveTextUsage, recordTextUsage } from "@/lib/ai/usage";
import { confirmedKeySentences, normalizeColumnLayout } from "@/lib/columnWebzine";
import { computeClauseBreaks } from "@/lib/lineBreakGroups";
import { MIN_CROP_SIDE, checkedCrop, checkedCropDetails } from "@/lib/columnCrop";
import { SITE_URL } from "@/content/site";
import { cleanTextStyle, cleanBodyStyles } from "@/lib/columnTypography";
import { automaticColumnSeo } from "@/lib/seo";
import { revalidatePublicColumn } from "@/lib/indexing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { readPreviewColumnImage, writePreviewColumnImage } from "@/lib/adminPreviewImages";
import { allowedQuestion } from "@/lib/geo-radar/keywordClassify";
import { compactTopic } from "@/lib/geo-radar/treatmentAliases";
import { sanitizeEditorDoc, editorDocToColumn, reconcileEditorDoc } from "@/lib/columnEditorDoc";

type SaveResult = { ok: true; version: string; publishedUrl?: string } | { ok: false; message: string; conflict?: boolean };
const conflict = { ok: false, conflict: true, message: "다른 곳에서 수정됨, 새로고침 필요" } as const;
const unauthorized = { ok: false, message: "관리자 로그인이 필요합니다." } as const;
const invalidInput = { ok: false, message: "저장할 내용을 확인해 주세요." } as const;

function text(value: unknown, max = 20000): string {
  if (typeof value !== "string" || value.length > max || value.includes("\0")) throw new Error("invalid text");
  return value;
}

function optionalText(value: unknown, max = 20000) {
  return value == null ? undefined : text(value, max);
}

function lines(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 120) throw new Error("invalid list");
  return value.map((item) => text(item));
}

function columnListError(code: string): never {
  redirect(`/admin/columns?error=${code}`);
}

async function insertColumn(input: Column, actor: string) {
  const client = createSupabaseAdminClient();
  let number = await readNextColumnNumber(client);
  for (let attempt = 0; attempt < 100; attempt++, number += BigInt(1)) {
    const slug = number.toString();
    const data = {
      ...input, slug, originalSlug: undefined, status: "draft" as const,
      publishedAt: undefined, updatedAt: koreanDate(),
    };
    const { data: row, error } = await client.from("columns").insert({
      slug, status: "draft", title: data.title, category_slug: data.categorySlug,
      concerns: data.concerns, treatment_slugs: data.treatmentSlugs, keywords: data.keywords,
      meta_title: data.metaTitle ?? null, meta_description: data.metaDescription ?? null,
      og_image: data.ogImage ?? null, og_image_alt: data.ogImageAlt ?? null, data,
      reviewed_at: data.reviewedAt || null, created_by: actor, updated_by: actor,
    }).select("id").single<{ id: string }>();
    if (!error) return row.id;
    if (error.code !== "23505") break;
  }
  return null;
}

export async function createColumn(form: FormData) {
  const session = await adminSession();
  const preview = isAdminPreview();
  if (!session && !preview) redirect("/admin/login");
  const value = form.get("title");
  const title = typeof value === "string" ? value.trim() : "";
  const selectedTreatments = [...new Set(form.getAll("treatments"))]
    .map((slug) => typeof slug === "string" ? getTreatment(slug)?.slug : undefined);
  const requestedFaqs = form.getAll("faqQuestions");

  if (!title || title.length > 180 || title.includes("\0") ||
      !selectedTreatments.every((slug) => slug !== undefined) || requestedFaqs.length > 5 ||
      !requestedFaqs.every((question) => typeof question === "string") ||
      !requestedFaqs.every(allowedQuestion)) {
    redirect("/admin/columns/new?error=input");
  }
  const { categorySlug, concern } = columnDefaults(selectedTreatments[0]);
  const draft = newColumn(title, "", categorySlug, selectedTreatments, [concern]);
  const faqQuestions = [...new Map(requestedFaqs.map((question) => [compactTopic(question), question.trim()])).values()]
    .filter((question) => compactTopic(question) !== compactTopic(title));
  if (faqQuestions.length) draft.faqs = faqQuestions.map((q) => ({ q, a: "", needsReview: true }));
  const id = await (session ? insertColumn(draft, session.account.user_id) : createPreviewDraft(draft)).catch(() => null);
  if (!id) redirect("/admin/columns/new?error=save");
  revalidatePath("/admin/columns");
  redirect(`/admin/columns/${id}/edit`);
}

export async function createAiDraft(_previous: { message: string }, form: FormData) {
  const preview = isAdminPreview();
  const session = await adminSession().catch(() => null);
  if (!session && !preview) return { message: "관리자 로그인 상태를 확인해 주세요." };

  const title = form.get("question");
  const memo = form.get("notes");
  const question = typeof title === "string" ? title.trim() : "";
  const notes = typeof memo === "string" ? memo.trim() : "";
  if (!question || question.length > 179 || question.includes("\0")) return { message: "질문을 1~179자로 입력해 주세요." };
  if (notes.length > 4000 || notes.includes("\0")) return { message: "핵심 내용은 4,000자 이내로 입력해 주세요." };
  const treatments = [...new Set(form.getAll("treatments"))].map((slug) => typeof slug === "string" ? getTreatment(slug) : undefined);
  const selected = treatments.filter((item) => item !== undefined);
  if (selected.length !== treatments.length) return { message: "대표 시술을 목록에서 골라 주세요." };

  const config = aiDraftConfig();
  const actor = session?.account.user_id;
  const author = session?.account.name.trim() || "대표원장 이호";
  let id: string | null;
  try {
    if (!config.key) return { message: "API 키 연결 후 사용 가능" };
    else {
      if (!actor) return { message: "관리자 로그인이 필요합니다." };
      const client = createSupabaseAdminClient();
      const reservation = await reserveTextUsage(client, config, actor);
      if (!reservation.id) return { message: reservation.message ?? "AI 사용량을 확인할 수 없습니다." };
      const result = await requestAiDraft(config, { question, treatments: selected.map((item) => item.name), notes });
      await recordTextUsage(client, reservation.id, result.usage);
      if (!result.draft) return { message: result.timedOut
        ? "초안 작성 시간이 초과됐습니다. 입력한 내용을 확인하고 다시 시도해 주세요."
        : "AI 초안을 만들지 못했습니다. 잠시 후 다시 시도해 주세요." };
      id = await insertColumn(aiDraftToColumn(result.draft, selected, author, false), actor);
    }
  } catch {
    return { message: "초안을 만들지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  if (!id) return { message: "초안을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  revalidatePath("/admin/columns");
  redirect(`/admin/columns/${id}/edit`);
}

export async function changeColumnStatus(id: string, version: string, intent: "duplicate" | "unpublish" | "archive") {
  const session = await adminSession();
  if (!session && !(isAdminPreview() && intent === "duplicate")) redirect("/admin/login");
  if (!["duplicate", "unpublish", "archive"].includes(intent)) columnListError("save");
  const result = await readAdminColumn(session?.client ?? null, id);
  if (!result || result.row.updated_at !== version) columnListError("conflict");

  const { row, workingCopy } = result;
  if (intent === "duplicate") {
    const copy: Column = {
      ...workingCopy, title: `${workingCopy.title.slice(0, 174)} (복제)`, reviewedAt: undefined,
    };
    const newId = await (session ? insertColumn(copy, session.account.user_id) : createPreviewDraft(copy)).catch(() => null);
    if (!newId) columnListError("save");
    revalidatePath("/admin/columns");
    redirect(`/admin/columns/${newId}/edit`);
  }
  if (!session) redirect("/admin/login");
  if (intent === "unpublish" && row.status !== "published") columnListError("conflict");
  const data: Column = { ...workingCopy, status: "draft", updatedAt: koreanDate() };
  const { data: changed, error } = await createSupabaseAdminClient().from("columns").update({
    title: data.title, data, draft_data: null, status: intent === "archive" ? "archived" : "draft",
    meta_title: data.metaTitle ?? null, meta_description: data.metaDescription ?? null,
    reviewed_at: dateOrNull(data.reviewedAt), updated_by: session.account.user_id,
  }).eq("id", id).eq("updated_at", version).select("id").maybeSingle();
  if (error) columnListError("save");
  if (!changed) columnListError("conflict");
  if (row.status === "published") revalidatePublicColumn(row.slug);
  revalidatePath("/admin/columns");
  redirect("/admin/columns");
}

function dateOrNull(value?: string) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value) throw new Error("invalid date");
  return value;
}

// The pictures a column may use: the ones already in it (with the originals of
// cropped ones), and files uploaded to this column's own folder.
function columnImages(id: string, columns: (Column | undefined)[]) {
  const known = new Set(columns.flatMap((column) => column?.sections ?? []).flatMap((section) => {
    const figures: ColumnFigureImage[] = section.kind === "image" ? [section] : [...(section.inlineFigures ?? []), ...(section.figure?.kind === "image" ? [section.figure] : [])];
    const lines = section.kind === "image" ? [] : section.body.flatMap((line) => inlineColumnImage.exec(line)?.[2] ?? []);
    return [...figures.flatMap((figure) => [figure.src, figure.original?.src ?? []].flat()), ...lines];
  }));
  const url = getSupabaseConfig()?.url;
  const imageOrigin = url ? new URL(`/storage/v1/object/public/column-images/articles/${id}/`, url).href : "";
  const isNew = (src: string) => Boolean(imageOrigin && src.startsWith(imageOrigin) && /^(?:ai-)?[0-9a-f-]+\.webp$/.test(src.slice(imageOrigin.length))) ||
    (isAdminPreview() && src.startsWith(`/api/admin/column-preview/${id}/`) && /^[a-f0-9-]+\.webp$/.test(src.split("/").at(-1) ?? ""));
  return { isNew, allows: (src: string) => known.has(src) || isNew(src) };
}

function cleanFigureDetails(figure: ColumnFigureDetails, src: string, allows: (src: string) => boolean): ColumnFigureDetails {
  const crop = checkedCropDetails(figure);
  if (crop.original && !allows(crop.original.src)) throw new Error("invalid original picture");
  const dimension = (value: unknown): number | undefined => {
    if (value == null) return;
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 12000) throw new Error("invalid image dimension");
    return value;
  };
  if (figure.size && !["small", "body", "wide"].includes(figure.size)) throw new Error("invalid image size");
  const pins = figure.pins;
  if (pins && (!Array.isArray(pins) || pins.length > 20)) throw new Error("invalid image pins");
  return {
    size: figure.size, source: optionalText(figure.source, 1000), width: dimension(figure.width), height: dimension(figure.height),
    aiGenerated: figure.aiGenerated === true || /\/ai-[a-f0-9-]+\.webp$/.test(src) || undefined,
    pins: pins?.map((pin) => {
      if (![pin.x, pin.y].every((coordinate) => typeof coordinate === "number" && Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 100)) throw new Error("invalid pin position");
      return { x: pin.x, y: pin.y, label: text(pin.label, 300) };
    }),
    ...crop,
  };
}

function cleanWorkingCopy(input: Column, original: Column, id: string, published?: Column): Column {
  const document = input.editorDoc ? sanitizeEditorDoc(input.editorDoc) : undefined;
  if (document) input = editorDocToColumn(document, input);
  const category = getCategory(input.categorySlug);
  if (!category || !Array.isArray(input.concerns) || !input.concerns.every((key) => concernKeys.some((concern) => concern === key) || original.concerns.includes(key))) {
    throw new Error("invalid publishing settings");
  }
  const knownSections = [...(published?.sections ?? []), ...original.sections];
  const originals = new Map(knownSections.flatMap((section) => section.kind === "image" ? [] : [[section.id, section]]));
  const { isNew: validNewImage, allows: allowedImage } = columnImages(id, [published, original]);
  const url = getSupabaseConfig()?.url;
  if (document) for (const block of (document.content ?? []).flatMap(node => node.type === "columnSection" ? node.content ?? [] : [node])) {
    if (block.type !== "columnFigure" || block.attrs?.data?.kind === "layers") continue;
    const src = text(block.attrs?.data?.src, 1500);
    if (!allowedImage(src)) throw new Error("invalid document figure");
    const { original: uncropped } = checkedCropDetails(block.attrs?.data);
    if (uncropped && !allowedImage(uncropped.src)) throw new Error("invalid original picture");
  }
  const videoOrigin = url ? new URL(`/storage/v1/object/public/column-videos/articles/${id}/`, url).href : "";
  const isYoutubeShorts = (src: string) => /^https:\/\/(?:www\.)?(?:youtube\.com\/shorts\/|youtu\.be\/)[\w-]+/.test(src.trim());
  const validVideoAsset = (src: string, previous?: string) => src === previous || isYoutubeShorts(src) ||
    Boolean(videoOrigin && src.startsWith(videoOrigin) && /^[0-9a-f-]+\.[a-z0-9]+$/.test(src.slice(videoOrigin.length)));
  if (!Array.isArray(input.sections) || input.sections.length > 100 || !Array.isArray(input.faqs) || input.faqs.length > 100) {
    throw new Error("invalid section count");
  }
  const ids = new Set<string>();
  const sections = input.sections.map((section): ColumnSection => {
    if (section.kind === "image") {
      const src = text(section.src, 1500);
      if (!allowedImage(src)) throw new Error("invalid image");
      const existing = original.sections.find((item) => item.kind === "image" && item.src === src);
      const dimensions = (value: unknown): value is number =>
        typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2400;
      const shape = existing?.kind === "image" ? { ratio: existing.ratio, width: existing.width, height: existing.height }
        : section.ratio === "original" && dimensions(section.width) && dimensions(section.height)
          ? { ratio: "original" as const, width: section.width, height: section.height }
          : { ratio: section.ratio === "4/5" ? "4/5" as const : "16/9" as const };
      return { kind: "image", src, alt: text(section.alt, 500), caption: text(section.caption, 1000), ...shape,
        ...cleanFigureDetails(section, src, allowedImage), width: section.width ?? shape.width, height: section.height ?? shape.height };
    }
    const sectionId = text(section.id, 100);
    const previous = originals.get(sectionId);
    if ((!previous && !/^section-[a-f0-9-]{36}$/i.test(sectionId)) || ids.has(sectionId)) throw new Error("invalid section ID");
    ids.add(sectionId);
    const body = lines(section.body);
    for (const paragraph of body) {
      const figure = inlineColumnImage.exec(paragraph.trim());
      if (figure && !allowedImage(figure[2])) throw new Error("invalid figure");
    }
    const bodySources = new Set(body.flatMap((paragraph) => inlineColumnImage.exec(paragraph.trim())?.[2] ?? []));
    if (section.inlineFigures && (!Array.isArray(section.inlineFigures) || section.inlineFigures.length > 120)) throw new Error("invalid figures");
    const inlineFigures = section.inlineFigures?.filter((item) => bodySources.has(item.src)).map((item): ColumnFigureImage => ({
      src: text(item.src, 1500), alt: text(item.alt, 500), caption: text(item.caption, 1000), ...cleanFigureDetails(item, item.src, allowedImage),
    }));
    const figure = section.figure?.kind === "image" ? (() => {
      const value = section.figure;
      const src = text(value.src, 1500);
      if (!allowedImage(src)) throw new Error("invalid figure");
      return { kind: "image" as const, src, caption: text(value.caption, 1000), alt: text(value.alt, 500), ...cleanFigureDetails(value, src, allowedImage) };
    })() : section.figure?.kind === "layers" ? { kind: "layers" as const, caption: text(section.figure.caption, 1000), needsReview: section.figure.needsReview === true || undefined } : undefined;
    const table = section.table ? {
      caption: optionalText(section.table.caption, 1000),
      head: lines(section.table.head).map(cell => text(cell, 1000)),
      rows: section.table.rows.slice(0, 120).map(row => lines(row).map(cell => text(cell, 2000))),
    } : document ? undefined : previous?.table;
    const callout = section.callout ? {
      eyebrow: text(section.callout.eyebrow, 300), title: text(section.callout.title, 400), body: text(section.callout.body),
    } : document ? undefined : previous?.callout;
    const twoCol = section.twoCol ? {
      items: section.twoCol.items.slice(0, 2).map((_, i) => ({
        eyebrow: text(section.twoCol!.items[i].eyebrow, 300),
        title: text(section.twoCol!.items[i].title, 400),
        body: text(section.twoCol!.items[i].body),
      })),
    } : document ? undefined : previous?.twoCol;
    return { ...previous, kind: "section", id: sectionId, no: "01", en: optionalText(section.en, 200), heading: text(section.heading, 400), body, inlineFigures,
      headingStyle: cleanTextStyle(section.headingStyle), leadStyle: cleanTextStyle(section.leadStyle), bodyStyles: cleanBodyStyles(section.bodyStyles, body.length),
      lead: optionalText(section.lead), figure, table, callout, twoCol, additionalBlocks: document ? section.additionalBlocks : previous?.additionalBlocks };
  });

  const reviewedAt = dateOrNull(optionalText(input.reviewedAt, 10)) ?? undefined;
  const faqFlags = new Map(original.faqs.map((faq) => [faq.q, faq]));
  const result: Column = {
    ...original,
    categorySlug: category.slug, concerns: [...new Set(input.concerns)],
    title: text(input.title, 180), titleStyle: cleanTextStyle(input.titleStyle), summary: text(input.summary), keyPoints: lines(input.keyPoints),
    metaTitle: optionalText(input.metaTitle, 180),
    key_sentences: input.key_sentences ? lines(input.key_sentences) : [],
    shortAnswer: input.shortAnswer ? {
      eyebrow: optionalText(input.shortAnswer.eyebrow, 300) ?? original.shortAnswer?.eyebrow ?? "핵심 답변",
      title: text(input.shortAnswer.title, 400), body: lines(input.shortAnswer.body),
      titleStyle: cleanTextStyle(input.shortAnswer.titleStyle), bodyStyles: cleanBodyStyles(input.shortAnswer.bodyStyles, input.shortAnswer.body.length),
      note: optionalText(input.shortAnswer.note),
    } : document ? undefined : original.shortAnswer,
    sections: numberArticleSections(sections),
    judgement: { recommend: lines(input.judgement.recommend), notRecommend: lines(input.judgement.notRecommend) },
    precautions: lines(input.precautions),
    faqs: input.faqs.map((faq) => {
      const q = text(faq.q, 1000);
      return { ...faqFlags.get(q), q, a: text(faq.a), summary: optionalText(faq.summary),
        answeredAt: dateOrNull(optionalText(faq.answeredAt, 10)) ?? faqFlags.get(q)?.answeredAt,
        needsReview: faq.needsReview === true || undefined,
        summaryNeedsReview: faq.summaryNeedsReview === true || undefined,
      };
    }),
    authorGreeting: optionalText(input.authorGreeting),
    reviewedAt, reviewedAtNeedsReview: reviewedAt ? undefined : original.reviewedAtNeedsReview,
    video: input.video?.src ? (() => {
      const src = text(input.video!.src, 1500);
      if (!validVideoAsset(src, original.video?.src)) throw new Error("invalid video");
      const poster = optionalText(input.video!.poster, 1500);
      if (poster && !validVideoAsset(poster, original.video?.poster)) throw new Error("invalid video poster");
      return { src, poster, title: optionalText(input.video!.title, 200), transcript: text(input.video!.transcript ?? "", 4000) };
    })() : undefined,
    // A new cover photo (배경 사진 바꾸기) must be an image uploaded for this column.
    heroImage: input.heroImage && input.heroImage !== original.heroImage ? (() => {
      const src = text(input.heroImage, 1500);
      if (src !== published?.heroImage && !validNewImage(src)) throw new Error("invalid cover image");
      return src;
    })() : original.heroImage,
    updatedAt: koreanDate(),
  };
  if ((result.key_sentences?.length ?? 0) > 3) throw new Error("too many key sentences");
  result.key_sentences = confirmedKeySentences(result);
  result.metaDescription = automaticColumnSeo(result).description;
  result.sections = result.sections.map((section) =>
    section.kind === "image" ? section : { ...section, clauseBreaks: section.body.map(computeClauseBreaks) });
  delete result.editorDoc;
  if (document) result.editorDoc = reconcileEditorDoc(document, result);
  return result;
}

export async function readColumnVersions(id: string): Promise<{ versions?: { id: string; created_at: string; data: Column; kind: string }[]; published?: Column | null; message?: string }> {
  const session = await adminSession();
  if (!session) return { message: "관리자 로그인 후 버전 기록을 확인할 수 있습니다." };
  const current = await readAdminColumn(session.client, id);
  if (!current) return { message: "칼럼을 찾을 수 없습니다." };
  const { data, error } = await createSupabaseAdminClient().from("column_revisions").select("id,data,saved_at").eq("column_id", id).order("saved_at", { ascending: false }).order("id", { ascending: false }).limit(50);
  if (error) return { message: "버전 기록을 불러오지 못했습니다." };
  return { versions: (data ?? []).map(v => ({ id: v.id, created_at: v.saved_at, data: normalizeColumnLayout(v.data as Column), kind: v.data.status === "published" ? "발행" : "저장" })), published: current.row.status === "published" ? normalizeColumnLayout(current.row.data) : null };
}

export async function saveColumn(id: string, version: string, input: Column, publish: boolean): Promise<SaveResult> {
  const session = await adminSession();
  if (!session && !isAdminPreview()) return unauthorized;
  if (typeof publish !== "boolean" || !input || JSON.stringify(input).length > 400000) return invalidInput;
  if (!session) {
    const row = await readPreviewDraft(id);
    if (!row) return unauthorized;
    if (publish) return { ok: false, message: "미리보기 모드에서는 임시저장만 할 수 있습니다." };
    if (row.updated_at !== version) return conflict;
    try {
      const saved = await savePreviewDraft(id, version, cleanWorkingCopy(input, normalizeColumnLayout(row.data), id));
      if (!saved) return conflict;
      revalidatePath("/admin/columns");
      return { ok: true, version: saved };
    } catch {
      return invalidInput;
    }
  }
  const result = await readAdminColumn(session.client, id);
  if (!result || result.row.updated_at !== version) return conflict;

  const { row, workingCopy } = result;
  let draft: Column;
  try {
    draft = cleanWorkingCopy(input, workingCopy, id, normalizeColumnLayout(row.data));
  } catch {
    return invalidInput;
  }

  let data = { ...draft, status: "draft" as Column["status"] };
  if (publish) {
    const publishing = { ...draft, publishedAt: row.published_at ?? undefined };
    // The same check as the publish window.
    const blocking = columnPublishIssues(publishing).filter((issue) => issue.level === "block");
    if (blocking.length) return { ok: false, message: `발행하지 못했습니다. ${blocking.length}개를 고쳐 주세요: ${blocking[0].title}` };
    data = normalizeForPublication(publishing, koreanDate());
    data.metaDescription = automaticColumnSeo(data).description;
  }
  const keepPublicSnapshot = row.status === "published" && !publish;
  const actor = session.account.user_id;
  const changes = keepPublicSnapshot ? { draft_data: data, updated_by: actor } : {
    title: data.title, status: data.status, data, draft_data: null, updated_by: actor,
    category_slug: data.categorySlug, concerns: data.concerns,
    published_at: row.published_at ?? data.publishedAt ?? null,
    reviewed_at: data.reviewedAt ?? null, meta_title: data.metaTitle ?? null, meta_description: data.metaDescription ?? null,
  };

  const { data: saved, error } = await createSupabaseAdminClient().from("columns").update(changes)
    .eq("id", id).eq("updated_at", version).neq("status", "archived").select("updated_at").maybeSingle<{ updated_at: string }>();
  if (error) return { ok: false, message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  if (!saved) return conflict;
  revalidatePath("/admin/columns");
  if (publish) revalidatePublicColumn(row.slug, { index: true });
  return { ok: true, version: saved.updated_at, publishedUrl: publish ? `/column/${encodeURIComponent(row.slug)}` : undefined };
}

export async function uploadColumnImage(id: string, form: FormData): Promise<{ src?: string; width?: number; height?: number; message?: string }> {
  const session = await adminSession();
  if (!session && !isAdminPreview()) return unauthorized;
  if (!await readAdminColumn(session?.client ?? null, id)) return conflict;
  const file = form.get("image");
  if (!(file instanceof File) || !file.size || file.size > 3.5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
    return { message: "JPG, PNG, WebP, AVIF 이미지를 선택해 주세요." };
  }

  try {
    const image = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 48_000_000 })
      .rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 87 }).toBuffer({ resolveWithObject: true });
    if (!session) return { src: await writePreviewColumnImage(id, image.data), width: image.info.width, height: image.info.height };
    const key = `articles/${id}/${form.get("aiGenerated") === "true" && imageApiKey() ? "ai-" : ""}${crypto.randomUUID()}.webp`;
    const bucket = createSupabaseAdminClient().storage.from("column-images");
    const { error } = await bucket.upload(key, image.data, { contentType: "image/webp", cacheControl: "31536000" });
    if (error) return { message: "이미지를 올리지 못했습니다." };
    return { src: bucket.getPublicUrl(key).data.publicUrl, width: image.info.width, height: image.info.height };
  } catch {
    return { message: "이미지를 처리하지 못했습니다. 파일 형식과 크기를 확인해 주세요." };
  }
}

type CropResult = { src: string; width: number; height: number; original: NonNullable<ColumnFigureDetails["original"]>; crop: ColumnFigureCrop; message?: undefined } | { src?: undefined; message: string };

// The bytes of a picture this column uses: its own storage folder, the site's
// files, or the local preview. Nothing else is ever fetched.
async function readColumnImage(id: string, src: string) {
  const preview = `/api/admin/column-preview/${id}/`;
  if (src.startsWith(preview)) return readPreviewColumnImage(id, src.slice(preview.length));
  const storage = getSupabaseConfig()?.url;
  const url = new URL(src, SITE_URL);
  const inStorage = storage && url.origin === new URL(storage).origin && url.pathname.startsWith("/storage/v1/object/public/column-images/");
  const onSite = url.origin === new URL(SITE_URL).origin && url.pathname.startsWith("/uploads/");
  if (!inStorage && !onSite) return null;
  const response = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!response.ok || Number(response.headers.get("content-length") ?? 0) > 40 * 1024 * 1024) return null;
  return Buffer.from(await response.arrayBuffer());
}

// 자르기: cuts a new file out of the uncropped picture. The original file stays
// as it is; the column changes only when the editor saves the new address.
export async function cropColumnImage(id: string, source: string, area: ColumnFigureCrop): Promise<CropResult> {
  const session = await adminSession();
  if (!session && !isAdminPreview()) return { message: unauthorized.message };
  const column = await readAdminColumn(session?.client ?? null, id);
  if (!column) return { message: conflict.message };
  if (typeof source !== "string" || source.length > 1500 || !columnImages(id, [column.row.data, column.workingCopy]).allows(source)) {
    return { message: "이 칼럼에서 쓰는 사진만 자를 수 있습니다." };
  }

  try {
    const bytes = await readColumnImage(id, source);
    if (!bytes) return { message: "원본 사진을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요." };
    // Turned upright first, as the browser shows it.
    const upright = sharp(bytes, { limitInputPixels: 48_000_000 }).rotate();
    const { autoOrient: { width, height } } = await upright.metadata();
    let crop: ColumnFigureCrop;
    try { crop = checkedCrop(area, { width, height }); } catch { return { message: "자를 위치가 사진을 벗어났습니다. 창을 닫고 다시 열어 주세요." }; }
    if (Math.min(crop.width, crop.height) < Math.min(MIN_CROP_SIDE, width, height)) return { message: "자른 사진이 너무 작습니다. 더 크게 잡아 주세요." };
    const image = await upright.extract({ left: crop.x, top: crop.y, width: crop.width, height: crop.height })
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 87 }).toBuffer({ resolveWithObject: true });
    const done = { width: image.info.width, height: image.info.height, original: { src: source, width, height }, crop };
    if (!session) return { src: await writePreviewColumnImage(id, image.data), ...done };
    const key = `articles/${id}/${/\/ai-[a-f0-9-]+\.webp$/.test(source) ? "ai-" : ""}${crypto.randomUUID()}.webp`;
    const bucket = createSupabaseAdminClient().storage.from("column-images");
    const { error } = await bucket.upload(key, image.data, { contentType: "image/webp", cacheControl: "31536000" });
    if (error) return { message: "자른 사진을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
    return { src: bucket.getPublicUrl(key).data.publicUrl, ...done };
  } catch {
    return { message: "사진을 자르지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}
