"use server";

import { adminSession, readAdminColumn } from "@/lib/adminColumnStore";
import { generateJSON, generateText, readImage, textConfig, type ImageInput } from "@/lib/ai/text";
import { aiErrorMessage } from "@/lib/ai/errors";
import { reserveTextUsage, recordTextUsage } from "@/lib/ai/usage";
import { findAdRuleWarnings } from "@/lib/adRules";
import { containsPlaceholder } from "@/content/columns";
import { aiImageModel, imageApiKey, requestColumnImages, type AiImageCandidate } from "@/lib/aiColumnImages";
import { DEFAULT_AI_IMAGE_DAILY_LIMIT } from "@/lib/clinicProfile";
import { getSiteSettings } from "@/lib/siteSettings";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function recommendKeySentences(id: string, candidates: string[]): Promise<{ suggestions?: string[]; message?: string }> {
  const config = textConfig("fast");
  if (!config.key) return { message: "API 키 연결 후 사용 가능" };
  const session = await adminSession();
  if (!session || !await readAdminColumn(session.client, id)) return { message: "관리자 로그인이 필요합니다." };
  if (!Array.isArray(candidates) || !candidates.length || candidates.length > 500 || candidates.some(item => typeof item !== "string" || !item.trim() || item.length > 4000) || candidates.join(" ").length > 80000) return { message: "본문의 문장을 확인해 주세요." };
  const eligible = [...new Set(candidates)].filter(item => !containsPlaceholder(item) && !/\[(?:원장 확인|광고 검토)/.test(item) && !findAdRuleWarnings(item).length);
  if (!eligible.length) return { suggestions: [], message: "추천할 수 있는 원문 문장이 없습니다." };
  const client = createSupabaseAdminClient();
  const reservation = await reserveTextUsage(client, config, session.account.user_id);
  if (!reservation.id) return { message: reservation.message };
  const result = await generateJSON(config, {
    instructions: "주어진 원문 문장 중 글의 질문에 가장 직접 답하는 최대 세 문장의 인덱스를 고르세요. 새 문장을 작성하지 마세요.",
    input: JSON.stringify(eligible.map((text, index) => ({ index, text }))), maxTokens: 2000, effort: "low", timeoutMs: 30_000,
    schema: { type: "object", additionalProperties: false, required: ["indices"], properties: { indices: { type: "array", maxItems: 3, items: { type: "integer", minimum: 0, maximum: 499 } } } },
    parse: value => {
      const indices = [...new Set((value as { indices: number[] }).indices)];
      if (indices.some(index => index >= eligible.length)) throw new Error("Invalid source sentence index");
      return indices.map(index => eligible[index]);
    },
    fallback: () => eligible.slice(0, 3),
  });
  await recordTextUsage(client, reservation.id, result.usage);
  return { suggestions: result.value, ...(result.fallback ? { message: result.error ? `${aiErrorMessage(result.error)} 원문 문장으로 추천했습니다.` : "AI 추천을 완료하지 못해 원문 문장으로 추천했습니다." } : {}) };
}

export async function generateAiColumnImages(id: string, form: FormData): Promise<{ images?: AiImageCandidate[]; message?: string }> {
  if (!imageApiKey()) return { message: "OpenAI 이미지 API 키 연결 후 사용 가능" };
  const session = await adminSession();
  if (!session || !await readAdminColumn(session.client, id)) return { message: "관리자 로그인이 필요합니다." };
  const description = form.get("description"), style = form.get("style"), referenceFile = form.get("reference"), source = form.get("referenceSource");
  const reference = referenceFile instanceof File && referenceFile.size > 0 ? referenceFile : undefined;
  const external = Boolean(reference && form.get("external") === "true");
  if (typeof description !== "string" || !description.trim() || description.length > 3000 || (style !== "photo" && style !== "illustration" && style !== "diagram") || typeof source !== "string" || source.length > 300 || (external && !source.trim()) || (reference && (reference.size > 3 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(reference.type)))) {
    return { message: "설명, 참고 이미지와 출처를 확인해 주세요." };
  }
  const { geo } = await getSiteSettings();
  const configuredLimit = geo.aiImageDailyLimit === undefined ? DEFAULT_AI_IMAGE_DAILY_LIMIT : Number(geo.aiImageDailyLimit);
  const limit = Number.isSafeInteger(configuredLimit) && configuredLimit >= 0 && configuredLimit <= 200 ? configuredLimit : DEFAULT_AI_IMAGE_DAILY_LIMIT;
  const { data: reserved, error } = await createSupabaseAdminClient().rpc("reserve_ai_image_usage", {
    p_admin_user_id: session.account.user_id, p_model: aiImageModel(Boolean(reference)), p_daily_limit: limit, p_image_count: 4,
  });
  if (error) return { message: "AI 이미지 사용량을 확인할 수 없습니다." };
  if (!reserved) return { message: `오늘 AI 이미지 한도(${limit}장)에 도달했습니다.` };
  try {
    const ratio = form.get("ratio");
    const images = await requestColumnImages({ description, style, reference, external, referenceSource: source.trim(), similar: !external && form.get("similar") === "true", ratio: ratio === "4:3" || ratio === "1:1" || ratio === "9:16" ? ratio : "16:9" });
    return { images };
  } catch { return { message: "AI 이미지를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요." }; }
}

export async function writeColumnImagePrompt(id: string, form: FormData): Promise<{ prompt?: string; message?: string }> {
  const config = textConfig();
  if (!config.key) return { message: "API 키 연결 후 사용 가능" };
  const session = await adminSession();
  if (!session || !await readAdminColumn(session.client, id)) return { message: "관리자 로그인이 필요합니다." };
  const selected = form.get("selected"), context = form.get("context"), file = form.get("reference");
  const reference = file instanceof File && file.size ? file : undefined;
  if (typeof selected !== "string" || typeof context !== "string" || selected.length > 8000 || context.length > 12000 || (!selected.trim() && !reference) || (reference && (reference.size > 3 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(reference.type)))) return { message: "선택한 글 또는 참고 이미지를 확인해 주세요." };
  const client = createSupabaseAdminClient();
  const reservation = await reserveTextUsage(client, config, session.account.user_id);
  if (!reservation.id) return { message: reservation.message };
  const request = {
    instructions: "글로리의원 웹진 이미지 생성용 상세 프롬프트를 한국어로 작성하세요. 선택 문장과 앞뒤 문단, 참고 이미지에 실제로 표현된 내용만 사용하세요. 참고 이미지가 있다면 먼저 보이는 대상과 구도를 설명하고 이를 바탕으로 프롬프트를 작성하세요. 구도, 스타일, 비율, 베이지·브라운 톤, 부드러운 빛과 여백을 구체적으로 작성하세요. 이미지에 글자, 실제 환자 얼굴, 전후 비교, 의료 장비 및 로고, 효과 과장, 자료에 없는 의학적 내용을 넣지 마세요. 참고 자료의 고유한 표현을 복제하지 마세요. 프롬프트만 반환하세요.",
    input: JSON.stringify({ selected, context, style: form.get("style"), ratio: form.get("ratio") }), maxTokens: 6000, effort: "low" as const, timeoutMs: 90_000,
  };
  try {
    const result = reference ? await readImage(config, { ...request, image: { mediaType: reference.type as ImageInput["mediaType"], base64: Buffer.from(await reference.arrayBuffer()).toString("base64") } }) : await generateText(config, request);
    await recordTextUsage(client, reservation.id, result.usage);
    const prompt = result.value?.slice(0, 3000);
    return prompt ? { prompt } : { message: result.error ? aiErrorMessage(result.error) : "이미지 프롬프트를 생성하지 못했습니다." };
  } catch { return { message: "이미지 프롬프트를 생성하지 못했습니다." }; }
}

export async function recommendEditSuggestions(id: string, paragraphs: string[]): Promise<{ suggestions?: import("@/lib/ai/editSuggestions").EditSuggestions; message?: string }> {
  const config = textConfig("fast");
  if (!config.key) return { message: "API 키 연결 후 사용 가능" };
  const session = await adminSession();
  if (!session || !await readAdminColumn(session.client, id)) return { message: "관리자 로그인이 필요합니다." };
  if (!Array.isArray(paragraphs) || !paragraphs.length || paragraphs.length > 300 || paragraphs.some(item => typeof item !== "string" || item.length > 20000) || paragraphs.join("\n").length > 80000) return { message: "본문을 확인해 주세요." };
  const { ruleEditSuggestions, validatedEditSuggestions } = await import("@/lib/ai/editSuggestions");
  const client = createSupabaseAdminClient();
  const reservation = await reserveTextUsage(client, config, session.account.user_id);
  if (!reservation.id) return { message: reservation.message };
  const index = { type: "integer", minimum: 0 };
  const result = await generateJSON(config, {
    instructions: "한국어 웹진 원문에 문단 분리와 띄어쓰기만 제안하세요. 원문 글자는 절대 바꾸지 마세요. paragraph는 입력 배열의 0부터 시작하는 번호, offset/start/end는 JavaScript UTF-16 기준 원문 인덱스입니다. breaks는 문장 끝의 마침표, 물음표, 느낌표 뒤 공백 다음에 오는 새 문장의 시작점입니다. 한 문단 5문장 이하와 그런데·하지만·그래서·따라서·예를 들면·물론·결국·사실·여기서 같은 전환어의 문맥을 고려하세요. spacing은 실제 원문 일부에 대해 공백 또는 탭만 추가·삭제할 수 있으며 줄바꿈·숫자·기호·비공백 글자를 바꾸지 마세요. 확실한 제안만 반환하세요.",
    input: JSON.stringify(paragraphs.map((text, paragraph) => ({ paragraph, text }))), maxTokens: 12_000, effort: "medium", timeoutMs: 110_000, totalMs: 160_000,
    schema: { type: "object", additionalProperties: false, required: ["breaks", "spacing"], properties: {
      breaks: { type: "array", maxItems: 60, items: { type: "object", additionalProperties: false, required: ["paragraph", "offset"], properties: { paragraph: index, offset: index } } },
      spacing: { type: "array", maxItems: 100, items: { type: "object", additionalProperties: false, required: ["paragraph", "start", "end", "replacement"], properties: { paragraph: index, start: index, end: index, replacement: { type: "string", maxLength: 300 } } } },
    } },
    parse: value => validatedEditSuggestions(paragraphs, value as import("@/lib/ai/editSuggestions").EditSuggestions),
    fallback: () => ruleEditSuggestions(paragraphs),
  });
  await recordTextUsage(client, reservation.id, result.usage);
  return { suggestions: result.value, ...(result.fallback ? { message: result.error ? `${aiErrorMessage(result.error)} 기존 문단·띄어쓰기 규칙을 사용했습니다.` : "AI 응답 검증에 실패해 기존 문단·띄어쓰기 규칙을 사용했습니다." } : {}) };
}
