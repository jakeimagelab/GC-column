import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { collectNaverKeywords, hasNaverSearchAdKeys } from "@/lib/geo-radar/naverSearchAd";
import { readGeoState, saveGeoKeywords } from "@/lib/geo-radar/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

// Monthly job (0 0 1 * *). Register in Vercel only when collection is ready.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return Response.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  if (!hasNaverSearchAdKeys()) return Response.json({ ok: false, message: "네이버 키 없음" }, { status: 503 });
  try {
    if ((await readGeoState(createSupabaseAdminClient())).status !== "ready") {
      return Response.json({ ok: false, message: "GEO 데이터베이스 설정이 필요합니다." }, { status: 503 });
    }
    const result = await saveGeoKeywords(await collectNaverKeywords());
    revalidatePath("/admin/geo");
    revalidatePath("/admin/columns/new");
    return Response.json({ ok: true, ...result });
  } catch {
    return Response.json({ ok: false, message: "월간 검색량 갱신에 실패했습니다." }, { status: 502 });
  }
}
