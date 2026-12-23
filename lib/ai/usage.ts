import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { TextConfig, TextUsage } from "./text";

export async function reserveTextUsage(db: SupabaseClient, config: TextConfig, actor: string | null) {
  if (!config.key) return { id: null, message: "API 키 연결 후 사용 가능" };
  try {
    const { data, error } = await db.rpc("reserve_ai_text_usage", { p_admin_user_id: actor, p_provider: config.provider, p_model: config.model });
    if (error) return { id: null, message: "AI 사용량을 확인할 수 없습니다. 0015_ai_text_provider.sql 적용 상태를 확인해 주세요." };
    return data ? { id: String(data), message: undefined } : { id: null, message: "텍스트 AI는 1분에 3회, 하루 30회까지 사용할 수 있습니다." };
  } catch { return { id: null, message: "AI 사용량 데이터베이스 연결을 확인해 주세요." }; }
}

export async function recordTextUsage(db: SupabaseClient, id: string, usage?: TextUsage) {
  if (!usage) return;
  try {
    const { error } = await db.from("ai_usage").update(usage).eq("id", id);
    if (error) console.warn("AI text usage could not be recorded.");
  } catch { console.warn("AI text usage could not be recorded."); }
}
