import { validGeoCron } from "@/lib/geo-radar/cronAuth";
import { getGeoRegion } from "@/lib/geo-radar/measureTypes";
import { enqueueGeoRun, geoErrorMessage } from "@/lib/geo-radar/measurementStore";
import { getGeoProviderStatuses } from "@/lib/geo-radar/providers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!validGeoCron(request)) return Response.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  if (!getGeoProviderStatuses().some((provider) => provider.status === "ready")) return Response.json({ ok: true, skipped: "AI API 키 또는 모델 미설정" });
  try {
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("geo_settings").select("value").eq("key", "schedule").single<{ value: { region: string } }>();
    if (error) throw error;
    const run = await enqueueGeoRun(db, getGeoRegion(data.value.region).key, "scheduled");
    return Response.json({ ok: true, run });
  } catch (error) {
    return Response.json({ ok: false, message: geoErrorMessage(error) });
  }
}
