import "server-only";

import { createHash } from "node:crypto";
import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import { activePopups, popupPosition, popupSeoulDay, type PopupPlacement, type PopupRow, type PopupSchedule } from "./popups";
import { isAdminPreview } from "./adminPreview";
import { promotionSlugFromLink } from "./promotionPaths";
import { getActivePromotions } from "./promotionsRepo";
import { createSupabaseAdminClient } from "./supabase/admin";
import { getSupabaseConfig } from "./supabase/config";
import { createSupabasePublicClient } from "./supabase/server";

export const POPUPS_TAG = "popups";
const publicFields = "id,image_pc,image_mobile,alt_text,link_url,open_in_new_tab,starts_at,ends_at,enabled,sort_order";
const adminFields = `${publicFields},title,updated_at`;
const previewPath = join(tmpdir(), `glory-popup-layout-${createHash("sha256").update(process.cwd()).digest("hex").slice(0, 12)}.json`);

const readPublicPopups = unstable_cache(async (projectUrl: string, seoulDay: string) => {
  const client = createSupabasePublicClient();
  if (!projectUrl || !seoulDay || !client) return [];

  const { data, error } = await client.from("popups").select(`${publicFields},position`)
    .eq("enabled", true).order("sort_order").order("id").returns<PopupSchedule[]>();
  if (error?.code === "42703" || error?.code === "PGRST204") {
    const legacy = await client.from("popups").select(publicFields)
      .eq("enabled", true).order("sort_order").order("id").returns<PopupSchedule[]>();
    return legacy.data ?? [];
  }
  if (error) {
    // A pending migration or Storage outage must not prevent access to the site.
    console.error("Home popups read failed", error.code);
    return [];
  }
  return data;
}, [POPUPS_TAG], { tags: [POPUPS_TAG], revalidate: 60 });

export async function getActiveHomePopups() {
  const config = getSupabaseConfig();
  if (!config) return [];
  // Date-based schedules must be recalculated on each visit, including at Seoul midnight.
  await connection();
  const now = new Date();
  const rows = await readPublicPopups(config.url, popupSeoulDay(now));
  const activePromotions = rows.some(({ link_url }) => promotionSlugFromLink(link_url))
    ? new Set((await getActivePromotions()).map(({ slug }) => slug)) : undefined;
  return activePopups(rows, now.getTime(), activePromotions);
}

export async function readPreviewPopups() {
  const { previewPopupSnapshot } = await import("./adminPreviewData");
  if (!isAdminPreview()) return { rows: [], now: Date.now() };
  let layout: PopupPlacement[];
  try {
    layout = JSON.parse(await readFile(previewPath, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return previewPopupSnapshot;
  }
  const rows = previewPopupSnapshot.rows.map((row) => {
    const index = layout.findIndex((item) => item.id === row.id);
    return index < 0 ? row : { ...row, sort_order: index + 1, position: popupPosition(layout[index].position) ?? {} };
  }).sort((a, b) => a.sort_order - b.sort_order);
  return { ...previewPopupSnapshot, rows };
}

export async function writePreviewPopupLayout(layout: PopupPlacement[]) {
  if (!isAdminPreview()) throw new Error("Preview layouts require local development");
  const dir = await mkdtemp(join(tmpdir(), "glory-popup-layout-"));
  try {
    const file = join(dir, "layout.json");
    await writeFile(file, JSON.stringify(layout), { mode: 0o600 });
    await rename(file, previewPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// The caller checks admin membership before loading the private titles.
export async function readAdminPopups() {
  const client = createSupabaseAdminClient();
  const rows: PopupRow[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    let { data, error } = await client.from("popups").select(`${adminFields},position`).order("sort_order").order("id")
      .range(offset, offset + pageSize - 1).returns<PopupRow[]>();
    if (error?.code === "42703" || error?.code === "PGRST204") {
      ({ data, error } = await client.from("popups").select(adminFields).order("sort_order").order("id")
        .range(offset, offset + pageSize - 1).returns<PopupRow[]>());
    }
    if (error || !data) throw new Error("Could not read home popups", { cause: error });
    rows.push(...data);
    if (data.length < pageSize) return { rows, now: Date.now() };
  }
}
