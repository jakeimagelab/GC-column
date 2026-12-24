import type { CSSProperties } from "react";
import type { Column } from "@/content/types";
import { getTreatment } from "@/content/treatments";

// Brand colours of a column page, shared by the public page and the editor
// canvas so both draw the same colours.
export function columnArticleStyle(column: Pick<Column, "primaryTreatment">): CSSProperties {
  const primaryTreatment = column.primaryTreatment ? getTreatment(column.primaryTreatment) : undefined;
  const xerf = column.primaryTreatment === "xerf";
  return {
    "--brand": primaryTreatment?.brandColor ?? "#8c7b6b",
    "--brand-strong": xerf ? "#e2897e" : primaryTreatment?.brandTextColor ?? primaryTreatment?.brandColor ?? "#8c7b6b",
    "--brand-label": xerf ? "#c8665c" : primaryTreatment?.brandTextColor ?? primaryTreatment?.brandColor ?? "#8c7b6b",
    "--brand-soft-head": xerf ? "#fce3df" : "#eee3d8",
    "--brand-soft": xerf ? "#fdf0ee" : "#f2ede6",
    "--brand-highlight": xerf ? "#fbd5cf" : "#eee3d8",
  } as CSSProperties;
}
