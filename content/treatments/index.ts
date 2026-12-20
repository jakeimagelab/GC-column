import type { TreatmentDetail } from "./types";
import { isTreatmentPageVisible } from "../treatments";
import { ondaTreatment } from "./onda";
import { thermageFlxTreatment } from "./thermage-flx";

export const treatmentDetails: TreatmentDetail[] = [thermageFlxTreatment, ondaTreatment];

export function getPublicTreatmentDetails() {
  return treatmentDetails.filter((treatment) => isTreatmentPageVisible(treatment.slug));
}

export function getTreatmentDetail(category: string, slug: string) {
  return treatmentDetails.find((treatment) => treatment.category === category && treatment.slug === slug);
}

export type { TreatmentDetail } from "./types";
