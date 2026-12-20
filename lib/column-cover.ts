import type { Column } from "@/content/types";
import { editorialSlug } from "./column-display";

const cardCovers = new Map([
  ["ulthera-low-volume-face", "/uploads/columns/ulthera-low-volume-face/ulthera-transducer-cheek.webp"],
  ["lifting-cold-compress", "/uploads/columns/lifting-cold-compress/ice-pack.webp"],
]);

export function getColumnCover(column: Pick<Column, "heroImage" | "listImage">) {
  return column.heroImage || column.listImage || "/uploads/glory-column-editorial-campaign-01.png";
}

export function getColumnCardCover(column: Pick<Column, "slug" | "originalSlug" | "heroImage" | "listImage">) {
  return cardCovers.get(editorialSlug(column)) ?? getColumnCover(column);
}
