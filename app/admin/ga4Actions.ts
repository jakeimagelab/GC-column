"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { adminSession } from "@/lib/adminColumnStore";
import { GA4_CACHE_TAG, isGa4Configured } from "@/lib/ga4";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function refreshGa4() {
  if (!await adminSession()) return "관리자 로그인이 필요합니다.";
  if (!isGa4Configured()) return "GA4를 연결한 뒤 새로고침할 수 있습니다.";

  const key = "ga4:manual-refresh";
  const now = Date.now();
  const updated_at = new Date(now).toISOString();
  const cutoff = new Date(now - 60_000).toISOString();
  try {
    const settings = createSupabaseAdminClient().from("site_settings");
    const { data, error } = await settings.update({ updated_at })
      .eq("key", key).lte("updated_at", cutoff).select("key").maybeSingle();
    if (error) throw error;

    if (!data) {
      const { error: insertError } = await settings.insert({ key, updated_at, value: {} });
      if (insertError?.code === "23505") return "방문 통계는 1분에 한 번 새로고침할 수 있습니다.";
      if (insertError) throw insertError;
    }

    revalidateTag(GA4_CACHE_TAG, { expire: 0 });
    revalidatePath("/admin");
    revalidatePath("/admin/columns");
    return "";
  } catch {
    console.error("GA4 refresh limit could not be checked");
    return "새로고침하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  }
}
