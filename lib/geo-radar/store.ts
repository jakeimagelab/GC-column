import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { isAdminPreview } from "@/lib/adminPreview";
import { readAdminColumn, readAdminColumns } from "@/lib/adminColumnStore";
import { readQuestions } from "@/lib/questionStore";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AiErrorKind } from "@/lib/ai/errors";
import { generateRootQuestions, mergeKeywords } from "./keywordQuestions";
import { phraseRootQuestions, validQuestionRewrite } from "./aiText";
import { buildRecommendations, type ColumnTopic, type ReaderQuestionTopic } from "./recommendQuestions";
import { readMeasurementMisses, readRequestedPrompt } from "./measurementStore";
import { allowedQuestion } from "./keywordClassify";
import { MAX_KEYWORDS_PER_IMPORT, type ClassifiedKeyword, type KeywordInput, type QuestionVariant, type RootQuestion } from "./types";

type GeoState = {
  roots: RootQuestion[];
  variants: QuestionVariant[];
  keywordCount: number;
  lastCollected: string | null;
  status: "ready" | "migration" | "unavailable";
};
export type KeywordImportResult = { imported: number; questions: number; collected_at: string; aiQuestions?: number; aiError?: AiErrorKind };

const emptyState: GeoState = { roots: [], variants: [], keywordCount: 0, lastCollected: null, status: "ready" };
const previewDirectory = join(tmpdir(), `glory-geo-keywords-${createHash("sha256").update(process.cwd()).digest("hex").slice(0, 16)}`);
type PreviewGeoState = { keywords: ClassifiedKeyword[]; roots: RootQuestion[]; variants: QuestionVariant[]; collectedAt: string | null };

function migrationError(error: unknown) {
  const code = (error as Partial<PostgrestError> | null)?.code;
  return code === "42P01" || code === "42703" || code === "PGRST205" || code === "PGRST202" || code === "PGRST204";
}

async function readPreviewGeo(): Promise<PreviewGeoState> {
  if (!isAdminPreview()) return { keywords: [], roots: [], variants: [], collectedAt: null };
  try {
    return JSON.parse(await readFile(join(previewDirectory, "questions.json"), "utf8")) as PreviewGeoState;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { keywords: [], roots: [], variants: [], collectedAt: null };
  }
}

async function changePreviewGeo<T>(change: (state: PreviewGeoState) => T): Promise<T> {
  if (!isAdminPreview()) throw new Error("관리자 로그인이 필요합니다.");
  await mkdir(previewDirectory, { recursive: true, mode: 0o700 });
  const lockPath = join(previewDirectory, "import.lock");
  const lock = await open(lockPath, "wx", 0o600).catch(() => null);
  if (!lock) throw new Error("다른 검색량 저장이 진행 중입니다. 잠시 후 다시 시도해 주세요.");
  const pending = join(previewDirectory, `${randomUUID()}.tmp`);
  try {
    const state = await readPreviewGeo();
    const result = change(state);
    await writeFile(pending, JSON.stringify(state), { mode: 0o600 });
    await rename(pending, join(previewDirectory, "questions.json"));
    return result;
  } finally {
    await lock.close();
    await Promise.all([rm(lockPath, { force: true }), rm(pending, { force: true })]);
  }
}

async function allRows<T>(client: SupabaseClient, table: string, fields: string, order = "id"): Promise<T[]> {
  const result: T[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await client.from(table).select(fields).order(order).range(offset, offset + size - 1).returns<T[]>();
    if (error) throw error;
    result.push(...data);
    if (data.length < size) return result;
  }
}

async function collectionRevision(client: SupabaseClient) {
  const { data, error } = await client.from("geo_keywords").select("collected_at").order("collected_at", { ascending: false }).limit(1).maybeSingle<{ collected_at: string }>();
  if (error) throw error;
  return data?.collected_at ?? null;
}

export async function readGeoState(client: SupabaseClient | null): Promise<GeoState> {
  if (!client) {
    const state = await readPreviewGeo();
    return { roots: state.roots, variants: state.variants, lastCollected: state.collectedAt, keywordCount: state.keywords.length, status: "ready" };
  }
  try {
    const [roots, variants, count, lastCollected] = await Promise.all([
      allRows<RootQuestion>(client, "geo_root_questions", "id,group_key,question,treatment_slug,treatment_slugs,modifier,source,status,search_volume,measured_at,glory_mentioned"),
      allRows<QuestionVariant>(client, "geo_question_variants", "id,root_question_id,question,intent,status,search_volume"),
      client.from("geo_keywords").select("id", { count: "exact", head: true }),
      collectionRevision(client),
    ]);
    if (count.error) throw count.error;
    return { roots, variants, keywordCount: count.count ?? 0, lastCollected, status: "ready" };
  } catch (error) {
    return { ...emptyState, status: migrationError(error) ? "migration" : "unavailable" };
  }
}

export async function saveGeoKeywords(input: KeywordInput[], preview = false, aiActor?: string): Promise<KeywordImportResult> {
  if (!input.length || input.length > MAX_KEYWORDS_PER_IMPORT) throw new Error("한 번에 키워드 1~10,000개를 올려 주세요.");
  const incoming = mergeKeywords([], input);
  if (preview) return changePreviewGeo((state) => {
    state.keywords = mergeKeywords(state.keywords, incoming);
    const candidates = generateRootQuestions(state.keywords);
    const byGroup = new Map(candidates.map((candidate) => [candidate.group_key, candidate]));
    const byQuestion = new Map(candidates.map((candidate) => [candidate.question, candidate]));
    for (const root of state.roots) {
      const candidate = (root.group_key ? byGroup.get(root.group_key) : undefined) ?? byQuestion.get(root.question);
      if (candidate) root.search_volume = candidate.search_volume;
      else if (root.source === "naver") root.search_volume = 0;
    }
    for (const candidate of candidates) {
      if (!state.roots.some((root) => root.group_key === candidate.group_key || root.question === candidate.question)) {
        state.roots.push({ ...candidate, id: randomUUID(), status: "draft", source: "naver", measured_at: null, glory_mentioned: null });
      }
    }
    state.collectedAt = new Date().toISOString();
    return { imported: incoming.length, questions: candidates.length, collected_at: state.collectedAt };
  });

  const client = createSupabaseAdminClient();
  try {
    let phrased: Map<string,string> | undefined;
    let aiError: AiErrorKind | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      const revision = await collectionRevision(client);
      const previous = await allRows<KeywordInput>(client, "geo_keywords", "seed,keyword,pc_volume,mobile_volume,competition,is_low_volume,source", "keyword_key");
      const merged = mergeKeywords(previous, incoming);
      let candidates = generateRootQuestions(merged);
      if (aiActor && !phrased) {
        const existing = await allRows<RootQuestion>(client, "geo_root_questions", "id,group_key,question");
        const groups = new Set(existing.map(root => root.group_key));
        const questions = new Set(existing.map(root => root.question));
        const fresh = candidates.filter(candidate => !groups.has(candidate.group_key) && !questions.has(candidate.question));
        const output = await phraseRootQuestions(client, fresh, aiActor);
        aiError = output.error;
        phrased = new Map(output.questions.filter((candidate, index) => candidate.question !== fresh[index].question && !questions.has(candidate.question)).map(candidate => [candidate.group_key, candidate.question]));
      }
      let aiQuestions = 0;
      if (phrased?.size) {
        const rewritten = candidates.map(candidate => {
          const question = phrased!.get(candidate.group_key);
          return question && validQuestionRewrite(candidate, question) ? { ...candidate, question } : candidate;
        });
        if (new Set(rewritten.map(candidate => candidate.question)).size === rewritten.length) {
          aiQuestions = rewritten.filter((candidate, index) => candidate.question !== candidates[index].question).length;
          candidates = rewritten;
        }
      }
      const { data, error } = await client.rpc("geo_import_keywords", { p_expected_revision: revision, p_rows: incoming, p_questions: candidates });
      if (error?.code === "40001") continue;
      if (error) throw error;
      return { ...data as KeywordImportResult, ...(aiActor ? { aiQuestions, aiError } : {}) };
    }
    throw new Error("다른 수집 작업이 진행 중입니다. 다시 시도해 주세요.");
  } catch (error) {
    if (migrationError(error)) throw new Error("먼저 Supabase에 0011_geo_keywords.sql을 적용해 주세요.");
    if (error instanceof Error) throw error;
    throw new Error("검색량과 질문을 저장하지 못했습니다. 관리자 설정을 확인해 주세요.");
  }
}

async function recommendationColumns(client: SupabaseClient | null): Promise<ColumnTopic[]> {
  const rows = await readAdminColumns(client);
  const results = await Promise.all(rows.map(({ id }) => readAdminColumn(client, id)));
  return results.flatMap((result) => result ? [
    { slug: result.row.slug, column: result.row.data },
    ...(result.workingCopy === result.row.data ? [] : [{ slug: result.row.slug, column: result.workingCopy }]),
  ] : []);
}

async function recommendationReaders(client: SupabaseClient | null): Promise<ReaderQuestionTopic[]> {
  if (!client) return (await readQuestions()).filter((question) => question.consentPrivacy && question.status !== "rejected")
    .map(({ id, question, columnSlug }) => ({ id, question, column_slug: columnSlug }));
  const rows: ReaderQuestionTopic[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await client.from("reader_questions").select("id,question,column_slug")
      .eq("consent_privacy", true).neq("status", "rejected").order("created_at", { ascending: false }).order("id")
      .range(offset, offset + size - 1).returns<ReaderQuestionTopic[]>();
    if (error) throw error;
    rows.push(...data);
    if (data.length < size) return rows;
  }
}

export async function readRecommendations(client: SupabaseClient | null, promptId?: string) {
  const [state, columns, readers, misses, requested] = await Promise.all([
    readGeoState(client), recommendationColumns(client), recommendationReaders(client).catch(() => []),
    readMeasurementMisses(Boolean(client)), readRequestedPrompt(Boolean(client), promptId),
  ]);
  const result = buildRecommendations(state.roots, state.variants, readers, columns, misses);
  if (!requested || !allowedQuestion(requested.question)) return { ...result, initialQuestion: undefined };
  const id = requested.variant_id ? `variant:${requested.variant_id}` : `root:${requested.root_question_id}`;
  const initialQuestion = result.recommendations.find((item) => item.id === id) ?? result.related.find((item) => item.id === id) ?? {
    id, question: requested.question, treatmentSlugs: requested.treatment_slugs, modifier: requested.modifier,
    kind: "urgent" as const, searchVolume: requested.search_volume, similar: false, reason: "GEO 레이더에서 선택한 질문",
  };
  return { ...result, initialQuestion };
}

export async function setGeoRootStatus(id: string, status: "draft" | "approved" | "rejected", preview: boolean) {
  if (preview) return changePreviewGeo((state) => {
    const root = state.roots.find((item) => item.id === id);
    if (!root) throw new Error("질문을 찾지 못했습니다.");
    root.status = status;
  });
  const { data, error } = await createSupabaseAdminClient().from("geo_root_questions").update({ status }).eq("id", id).select("id").maybeSingle();
  if (error || !data) throw new Error("질문 상태를 저장하지 못했습니다.");
}

export async function addGeoVariant(rootId: string, question: string, intent: string | null, preview: boolean) {
  if (preview) return changePreviewGeo((state) => {
    if (!state.roots.some((root) => root.id === rootId)) throw new Error("질문을 찾지 못했습니다.");
    if (state.variants.some((variant) => variant.root_question_id === rootId && variant.question === question)) throw new Error("이미 등록된 베리에이션입니다.");
    state.variants.push({ id: randomUUID(), root_question_id: rootId, question, intent, status: "draft", search_volume: null });
  });
  const { error } = await createSupabaseAdminClient().from("geo_question_variants").insert({ root_question_id: rootId, question, intent });
  if (error) throw new Error(error.code === "23505" ? "이미 등록된 베리에이션입니다." : "베리에이션을 저장하지 못했습니다.");
}

export async function setGeoVariantStatus(id: string, status: "approved" | "rejected", preview: boolean) {
  if (preview) return changePreviewGeo((state) => {
    const variant = state.variants.find((item) => item.id === id);
    if (!variant) throw new Error("베리에이션을 찾지 못했습니다.");
    variant.status = status;
  });
  const { data, error } = await createSupabaseAdminClient().from("geo_question_variants").update({ status }).eq("id", id).select("id").maybeSingle();
  if (error || !data) throw new Error("베리에이션 상태를 저장하지 못했습니다.");
}
