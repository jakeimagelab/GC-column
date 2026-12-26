import type { Column } from "@/content/types";
import { editorialSlug } from "./column-display";

const cardCovers = new Map([
  ["ulthera-low-volume-face", "/uploads/columns/ulthera-low-volume-face/ulthera-transducer-cheek.webp"],
  ["lifting-cold-compress", "/uploads/columns/lifting-cold-compress/ice-pack.webp"],
]);

type CoverSource = Pick<Column, "slug" | "originalSlug" | "heroImage" | "listImage">;

// The article's cover photo. A column without one of its own (배경 사진) shows
// the picture its card uses in the lists.
export function getColumnCover(column: CoverSource) {
  return column.heroImage || cardCovers.get(editorialSlug(column)) || column.listImage || "/uploads/glory-column-editorial-campaign-01.png";
}

export function getColumnCardCover(column: CoverSource) {
  return cardCovers.get(editorialSlug(column)) ?? getColumnCover(column);
}
