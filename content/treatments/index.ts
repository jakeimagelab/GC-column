import type { TreatmentDetail } from "./types";
import { isTreatmentPageOpen } from "../treatments";
import { ondaTreatment } from "./onda";
import { thermageFlxTreatment } from "./thermage-flx";

export const treatmentDetails: TreatmentDetail[] = [thermageFlxTreatment, ondaTreatment];

// Treatment pages open to visitors (llms.txt lists only addresses that answer).
export function getPublicTreatmentDetails() {
  return treatmentDetails.filter((treatment) => isTreatmentPageOpen(treatment.slug));
}

export function getTreatmentDetail(category: string, slug: string) {
  return treatmentDetails.find((treatment) => treatment.category === category && treatment.slug === slug);
}

export type { TreatmentDetail } from "./types";
