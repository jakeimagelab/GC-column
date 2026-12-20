import { validGeoCron } from "@/lib/geo-radar/cronAuth";
import { geoErrorMessage, isGeoMigrationError } from "@/lib/geo-radar/measurementStore";
import { runGeoWorker } from "@/lib/geo-radar/worker";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!validGeoCron(request)) return Response.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  try {
    const jobs = await runGeoWorker(createSupabaseAdminClient());
    return Response.json({ ok: true, processed: jobs.length, jobs });
  } catch (error) {
    return Response.json({ ok: false, message: geoErrorMessage(error) }, { status: isGeoMigrationError(error) ? 503 : 500 });
  }
}
