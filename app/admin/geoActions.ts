"use server";

import { revalidatePath } from "next/cache";
import { isAdminPreview } from "@/lib/adminPreview";
import { adminSession } from "@/lib/adminColumnStore";
import { allowedQuestion } from "@/lib/geo-radar/keywordClassify";
import { validateKeywordVolume, validateSeed } from "@/lib/geo-radar/keywordQuestions";
import { collectNaverKeywords, hasNaverSearchAdKeys } from "@/lib/geo-radar/naverSearchAd";
import { addGeoVariant, readGeoState, saveGeoKeywords, setGeoRootStatus, setGeoVariantStatus, type KeywordImportResult } from "@/lib/geo-radar/store";
import { aiErrorMessage } from "@/lib/ai/errors";
import { MAX_KEYWORDS_PER_IMPORT, type KeywordInput } from "@/lib/geo-radar/types";

type ActionResult = { ok: boolean; message: string };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function geoAccess() {
  const preview = isAdminPreview();
  const session = await adminSession().catch(() => null);
  if (!session && !preview) throw new Error("관리자 로그인이 필요합니다.");
  return { preview, client: session?.client ?? null, actor: session?.account.user_id };
}

function refreshQuestions() {
  revalidatePath("/admin/geo");
  revalidatePath("/admin/columns/new");
}

function importMessage(result: KeywordImportResult, aiMode: boolean) {
  const saved = `키워드 ${result.imported.toLocaleString("ko-KR")}개 저장 · 질문 ${result.questions.toLocaleString("ko-KR")}개 집계 완료`;
  if (!aiMode) return saved;
  return `${saved} · AI 문장 ${result.aiQuestions ?? 0}개 다듬기 (나머지는 규칙 기반)${result.aiError ? ` · ${aiErrorMessage(result.aiError)}` : ""}`;
}

function failed(error: unknown): ActionResult {
  return { ok: false, message: error instanceof Error ? error.message : "질문 관리 작업을 완료하지 못했습니다." };
}

export async function importNaverKeywordWorkbooks(files: unknown, aiMode = false): Promise<ActionResult> {
  try {
    const { preview, actor } = await geoAccess();
    if (!Array.isArray(files) || !files.length) throw new Error("네이버 키워드 엑셀을 선택해 주세요.");
    const rows: KeywordInput[] = [];
    for (const file of files) {
      const seed = validateSeed(file?.seed);
      if (!Array.isArray(file?.rows) || !file.rows.length || rows.length + file.rows.length > MAX_KEYWORDS_PER_IMPORT) {
        throw new Error("한 번에 키워드 1~10,000개를 올려 주세요.");
      }
      for (const row of file.rows) rows.push({ ...validateKeywordVolume(row), seed, source: "excel_upload" });
    }
    const result = await saveGeoKeywords(rows, preview, aiMode === true ? actor : undefined);
    refreshQuestions();
    return { ok: true, message: importMessage(result, aiMode) };
  } catch (error) { return failed(error); }
}

export async function importNaverSearchAd(aiMode = false): Promise<ActionResult> {
  try {
    const { preview, client, actor } = await geoAccess();
    if (!hasNaverSearchAdKeys() || preview) return { ok: false, message: "네이버 키 없음 · 키워드 엑셀을 올려 주세요." };
    const state = await readGeoState(client);
    if (state.status !== "ready") return { ok: false, message: "먼저 GEO 데이터베이스 설정을 확인해 주세요." };
    const rows = await collectNaverKeywords();
    const result = await saveGeoKeywords(rows, false, aiMode === true ? actor : undefined);
    refreshQuestions();
    return { ok: true, message: importMessage(result, aiMode) };
  } catch (error) { return failed(error); }
}

export async function changeGeoRootStatus(id: string, status: "draft" | "approved" | "rejected"): Promise<ActionResult> {
  try {
    const { preview } = await geoAccess();
    if (!uuid.test(id) || !["draft", "approved", "rejected"].includes(status)) throw new Error("질문을 확인해 주세요.");
    await setGeoRootStatus(id, status, preview);
    refreshQuestions();
    return { ok: true, message: "질문 상태를 저장했습니다." };
  } catch (error) { return failed(error); }
}

export async function createGeoVariant(rootId: string, question: string, intent: string): Promise<ActionResult> {
  try {
    const { preview } = await geoAccess();
    if (!uuid.test(rootId) || typeof question !== "string" || !allowedQuestion(question) || typeof intent !== "string" || intent.length > 30) {
      throw new Error("질문을 확인해 주세요. 의료광고 금지 표현과 전후 비교·금액 질문은 사용할 수 없습니다.");
    }
    await addGeoVariant(rootId, question.trim(), intent.trim() || null, preview);
    refreshQuestions();
    return { ok: true, message: "베리에이션을 추가했습니다." };
  } catch (error) { return failed(error); }
}

export async function changeGeoVariantStatus(id: string, status: "approved" | "rejected"): Promise<ActionResult> {
  try {
    const { preview } = await geoAccess();
    if (!uuid.test(id) || !["approved", "rejected"].includes(status)) throw new Error("베리에이션을 확인해 주세요.");
    await setGeoVariantStatus(id, status, preview);
    refreshQuestions();
    return { ok: true, message: "베리에이션 상태를 저장했습니다." };
  } catch (error) { return failed(error); }
}
