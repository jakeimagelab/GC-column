import { promotionSlugFromLink } from "./promotionPaths";

export const MAX_HOME_POPUPS = 5;
export const MAX_DESKTOP_POPUPS = 3;
export const POPUP_AD_NOTICE = "가격·할인·이벤트가 들어간 팝업은 의료광고 심의 대상일 수 있습니다. 등록 전에 확인하세요.";

export type PopupDevice = "desktop" | "mobile";
export type PopupPoint = { x: number; y: number };
export type PopupPosition = Partial<Record<PopupDevice, PopupPoint>>;
export type PopupPlacement = { id: string; version: string; position: PopupPosition };

export const defaultPopupPosition: Record<PopupDevice, PopupPoint> = {
  desktop: { x: 50, y: 50 },
  mobile: { x: 50, y: 0 },
};

export function popupPosition(value: unknown): PopupPosition | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const position: PopupPosition = {};
  for (const device of ["desktop", "mobile"] as const) {
    if (!(device in value)) continue;
    const point = (value as Record<string, unknown>)[device];
    if (!point || typeof point !== "object") return null;
    const { x, y } = point as PopupPoint;
    if (![x, y].every((axis) => Number.isInteger(axis) && axis >= 0 && axis <= 100)) return null;
    position[device] = { x, y };
  }
  return position;
}

export type HomePopup = {
  id: string;
  image_pc: string;
  image_mobile: string | null;
  alt_text: string;
  link_url: string | null;
  open_in_new_tab: boolean;
  position?: PopupPosition;
};

export type PopupSchedule = Omit<HomePopup, "image_pc"> & {
  image_pc: string | null;
  starts_at: string | null;
  ends_at: string | null;
  enabled: boolean;
  sort_order: number;
};

export type PopupRow = PopupSchedule & {
  title: string;
  updated_at: string;
};

const seoulDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

export function popupSeoulDay(date = new Date()) {
  return seoulDate.format(date);
}

export function popupDateInput(value: string | null, end = false) {
  // The database end is exclusive, while the field shows the last displayed day.
  return value ? popupSeoulDay(new Date(Date.parse(value) - (end ? 1 : 0))) : "";
}

export function popupDateBoundary(value: string, end = false): string | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Invalid date");
  const instant = new Date(`${value}T00:00:00+09:00`);
  if (!Number.isFinite(instant.getTime()) || popupSeoulDay(instant) !== value) throw new Error("Invalid date");
  if (end) instant.setUTCDate(instant.getUTCDate() + 1);
  return instant.toISOString();
}

export function popupStatus(row: PopupSchedule, now: number) {
  if (!row.enabled) return "off";
  if (row.ends_at && Date.parse(row.ends_at) <= now) return "ended";
  if (row.starts_at && Date.parse(row.starts_at) > now) return "scheduled";
  return "live";
}

export function popupLink(value: string) {
  if (!value || /[\\\s\p{Cc}]/u.test(value)) return null;
  if (value.startsWith("/") && !value.startsWith("//")) return { href: value, external: false };
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password
      ? { href: url.href, external: true } : null;
  } catch {
    return null;
  }
}

export function popupImageSource(value: string) {
  return popupLink(value)?.href ?? null;
}

export function activePopups(rows: PopupSchedule[], now: number, activePromotions?: ReadonlySet<string>): HomePopup[] {
  return rows.filter((row) => popupStatus(row, now) === "live")
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)).flatMap((row) => {
    const image = row.image_pc && popupImageSource(row.image_pc);
    const alt = row.alt_text.trim();
    if (!image || !alt) return [];
    const link = row.link_url ? popupLink(row.link_url) : null;
    const promotion = promotionSlugFromLink(link?.href ?? null);
    if (promotion && activePromotions && !activePromotions.has(promotion)) return [];
    return [{
      id: row.id,
      image_pc: image,
      image_mobile: row.image_mobile ? popupImageSource(row.image_mobile) : null,
      alt_text: alt,
      link_url: link?.href ?? null,
      open_in_new_tab: Boolean(link?.external && row.open_in_new_tab),
      position: popupPosition(row.position) ?? {},
    }];
  }).slice(0, MAX_HOME_POPUPS);
}
