import { popupDateInput } from "./popups";

export const promotionBackgrounds = {
  thermage: { label: "써마지", src: "/uploads/promotion-bg/thermage-purple.webp" },
  onda: { label: "온다", src: "/uploads/promotion-bg/onda-green.webp" },
  ulthera: { label: "울쎄라", src: "/uploads/promotion-bg/ulthera-gold.webp" },
  white: { label: "화이트", src: "/uploads/promotion-bg/default-white.webp" },
} as const;

export const promotionRanges = {
  thumb_size: { label: "크기 (%)", min: 40, max: 260 },
  thumb_x: { label: "좌우 (px)", min: -250, max: 250 },
  thumb_y: { label: "아래 여백 (px)", min: -200, max: 200 },
} as const;

export type PromotionItem = { name: string; sub: string; regular_price: string; event_price: string };

export type Promotion = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  thumb_image: string;
  thumb_mode: "photo" | "equipment";
  thumb_overlay: boolean;
  thumb_bg: keyof typeof promotionBackgrounds;
  thumb_size: number;
  thumb_x: number;
  thumb_y: number;
  detail_image: string | null;
  detail_image_alt: string;
  target: string;
  items: PromotionItem[];
  notice: string;
  booking_url: string | null;
  related_treatment: string | null;
  related_column_slug: string | null;
  starts_at: string | null;
  ends_at: string | null;
  enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type PromotionFields = Omit<Promotion, "id" | "sort_order" | "created_at" | "updated_at">;

export function readPromotionItems(value: unknown): PromotionItem[] {
  if (!Array.isArray(value)) return [];
  const readCell = (cell: unknown) => typeof cell === "string" ? cell.trim() : typeof cell === "number" ? String(cell) : "";
  return value.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    return [{
      name: readCell(item.name), sub: readCell(item.sub),
      regular_price: readCell(item.regular_price), event_price: readCell(item.event_price),
    }];
  });
}

export const blankPromotion: PromotionFields = {
  slug: "", title: "", summary: "", category: "",
  thumb_image: "", thumb_mode: "photo", thumb_overlay: true, thumb_bg: "white", thumb_size: 86, thumb_x: 0, thumb_y: 22,
  detail_image: null, detail_image_alt: "", target: "", items: [], notice: "", booking_url: null,
  related_treatment: null, related_column_slug: null, starts_at: null, ends_at: null, enabled: false,
};

export const promotionStatusLabels = { live: "진행 중", scheduled: "예정", ended: "종료", off: "숨김" } as const;

export function promotionStatus(promotion: Pick<Promotion, "enabled" | "starts_at" | "ends_at">, now: number) {
  if (!promotion.enabled) return "off";
  if (promotion.ends_at && Date.parse(promotion.ends_at) <= now) return "ended";
  if (promotion.starts_at && Date.parse(promotion.starts_at) > now) return "scheduled";
  return "live";
}

export function promotionPeriod(promotion: Pick<Promotion, "starts_at" | "ends_at">) {
  const start = popupDateInput(promotion.starts_at).replaceAll("-", ".");
  const end = popupDateInput(promotion.ends_at, true).replaceAll("-", ".");
  return { start, end, label: start && end ? `${start} – ${end}` : start ? `${start}부터` : end ? `~ ${end}` : "" };
}

export function suggestPromotionSlug(title: string, fallback: string) {
  return title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").slice(0, 100).replace(/^-|-$/g, "") || fallback;
}
